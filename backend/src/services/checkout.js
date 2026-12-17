const { createHash } = require("node:crypto");
const { Types } = require("mongoose");
const Product = require("../models/Product");
const SellerProfile = require("../models/SellerProfile");
const Category = require("../models/Category");
const Order = require("../models/Order");
const { generateOrderReference } = require("../utils/orderReference");

class CheckoutError extends Error {
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}

const digest = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

// L'index unique _id existe déjà, y compris sur les anciennes bases.
// La portée est celle du compte authentifié. La clé n'est jamais une autorisation.
const orderId = (customer, key) => new Types.ObjectId(
  digest(["checkout-v1", String(customer), key]).slice(0, 24),
);

function samePurchase(order, payload) {
  // Normalise les valeurs par défaut de l'adresse comme lors de l'insertion.
  const address = new Order({ shippingAddress: payload.shippingAddress ?? {} }).shippingAddress;
  return order.paymentMethod === payload.paymentMethod &&
    order.fulfillmentMethod === payload.fulfillmentMethod &&
    order.customerPhone === payload.customerPhone &&
    order.notes === (payload.notes || "") &&
    ["street", "city", "region", "country", "postalCode"].every(
      (key) => order.shippingAddress[key] === address[key],
    ) &&
    order.items.length === payload.items.length &&
    order.items.every((line, index) => line.product.equals(payload.items[index].product) &&
      line.quantity === payload.items[index].quantity);
}

async function readBasket(items, session = null) {
  const ids = items.map((item) => item.product.toLowerCase());
  const products = await Product.find({
    _id: { $in: ids }, status: { $in: ["active", "out_of_stock"] },
  }).session(session).lean();
  if (products.length !== items.length) {
    throw new CheckoutError("Un article est indisponible ou présent deux fois. Vérifiez le panier.");
  }
  const seller = products[0].seller;
  if (products.some((product) => !product.seller.equals(seller))) {
    throw new CheckoutError("Passez une commande distincte pour chaque vendeur.");
  }
  const sellerFilter = { _id: seller, status: "approved" };
  // Prendre le verrou du vendeur pendant l'achat, y compris face à une
  // suspension simultanée. Une simple consultation ne modifie rien.
  const approved = session
    ? await SellerProfile.findOneAndUpdate(sellerFilter, { $currentDate: { updatedAt: true } },
        { session, timestamps: false, projection: { _id: 1 } })
    : await SellerProfile.exists(sellerFilter);
  if (!approved) throw new CheckoutError("Cette boutique est indisponible.");
  const categories = [...new Set(products.map((p) => String(p.category)))];
  const active = await Category.countDocuments({
    _id: { $in: categories }, isActive: true,
  }).session(session);
  if (active !== categories.length) throw new CheckoutError("Une catégorie est indisponible.");

  const byId = new Map(products.map((p) => [String(p._id), p]));
  const lines = items.map(({ quantity }, i) => {
    const p = byId.get(ids[i]);
    return {
      product: ids[i], quantity, name: p.name, price: p.price, sku: p.sku || "",
      stock: p.status === "active" ? p.stockQuantity : 0,
    };
  });
  const subtotal = lines.reduce((sum, line) => sum + line.quantity * line.price, 0);
  const deliveryFee = Math.max(...products.map((p) => p.isFreeDelivery ? 0 : p.deliveryFee || 0));
  // Le stock ne fait pas partie du prix accepté. Il sera vérifié à la réservation.
  const prices = lines.map((l) => [l.product, l.name, l.price, l.quantity]);
  const quote = {
    lines: lines.map(({ product, quantity, name, price, stock }) => ({ product, quantity, name, price, stock })),
    subtotal, deliveryFee,
    home_delivery: digest([prices, deliveryFee, "home_delivery"]),
    seller_pickup: digest([prices, 0, "seller_pickup"]),
  };
  return { seller, lines, quote };
}

async function placeOrder(customer, payload) {
  const { attemptId, quoteId, fulfillmentMethod } = payload;
  const _id = orderId(customer, attemptId);
  const replay = (order) => {
    if (!samePurchase(order, payload)) {
      throw new CheckoutError("Cet achat a déjà été enregistré. Consultez vos commandes.", 409);
    }
    return { order, created: false };
  };
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await Order.db.transaction(async (session) => {
        const existing = await Order.findOne({ _id, customer }).session(session);
        if (existing) return replay(existing);
        const { seller, lines, quote } = await readBasket(payload.items, session);
        if (quoteId !== quote[fulfillmentMethod]) {
          throw new CheckoutError("Le prix ou la livraison a changé. Vérifiez le nouveau total avant de confirmer.", 409);
        }
        for (const line of lines) {
          const result = await Product.updateOne(
            { _id: line.product, seller, status: "active", stockQuantity: { $gte: line.quantity } },
            { $inc: { stockQuantity: -line.quantity, version: 1 } },
            { session },
          );
          if (!result.matchedCount) throw new CheckoutError("Stock insuffisant pour " + line.name + ".");
        }
        const order = new Order({
          _id, reference: generateOrderReference(), customer, seller,
          items: lines.map(({ product, name, price, sku, quantity }) => ({
            product, productName: name, unitPrice: price, sku, quantity,
          })),
          paymentMethod: payload.paymentMethod, fulfillmentMethod,
          deliveryFee: fulfillmentMethod === "home_delivery" ? quote.deliveryFee : 0,
          shippingAddress: payload.shippingAddress || {},
          customerPhone: payload.customerPhone, notes: payload.notes || "",
        });
        await order.save({ session });
        return { order, created: true };
      }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
    } catch (error) {
      // Une collision annule toute la transaction. Ne jamais continuer dans
      // la session annulée ni compenser manuellement un stock déjà restauré.
      if (error.code !== 11000) throw error;
      const existing = await Order.findOne({ _id, customer });
      if (existing) return replay(existing);
      if (!error.keyPattern?.reference || attempt === 2) throw error;
    }
  }
}

module.exports = { CheckoutError, placeOrder, readBasket, orderId };
