/**
 * Controller: orderController
 *
 * Role exact du fichier:
 *   Implemente les 6 endpoints commandes:
 *     - create           POST   /api/orders                       (authenticate)
 *     - listMine         GET    /api/orders/mine                  (authenticate)
 *     - statsMine        GET    /api/orders/mine/stats            (authenticate)
 *     - listSeller       GET    /api/orders/seller                (authenticate + requireApprovedSeller)
 *     - getByReference   GET    /api/orders/:reference            (authenticate)
 *     - updateStatus     PATCH  /api/orders/:reference/status     (authenticate)
 *
 * Ou il est utilise:
 *   - backend/src/routes/orderRoutes.js
 *
 * Chaines de middlewares attendues:
 *   - Toutes les routes sont authentifiees (aucune route publique).
 *   - listSeller exige en plus un SellerProfile approved (chargement
 *     req.sellerProfile par le middleware).
 *
 * Pourquoi pas d'ownership middleware reutilisable:
 *   La verification d'ownership commande necessite de charger l'ordre
 *   (et eventuellement le SellerProfile du user). On fait ces lookups
 *   dans chaque handler qui en a besoin, evitant un middleware qui ferait
 *   deja le findById en avance.
 *
 * Regles metier critiques (cf. decisions Jour 19):
 *   - MONO-VENDEUR strict: tous les items[].product doivent avoir le meme
 *     seller. Sinon 422 "Panier multi-vendeur non supporte".
 *   - Seul status="active" est commandable. "out_of_stock"/"draft"/
 *     "archived" -> 422.
 *   - Snapshot productName + unitPrice a la creation (proteger l'historique
 *     si le vendeur modifie le produit plus tard).
 *   - Réservation et commande dans une seule transaction MongoDB.
 *   - deliveryFee:
 *       seller_pickup        -> 0
 *       home_delivery        -> max(product.deliveryFee) des items non-gratuits
 *                               (ou 0 si tous gratuits)
 *   - customer (=req.user._id) et seller (=produit) sont injectes serveur.
 *     currency forcee a "GNF".
 *   - shippingAddress: REQUISE si fulfillmentMethod=home_delivery.
 *     Sinon optionnelle (peut etre vide).
 *   - reference: generee + retry sur E11000 (collision tres rare).
 *
 *   Machine d'etat:
 *     pending  -> confirmed | cancelled
 *     confirmed -> preparing | cancelled
 *     preparing -> shipped | cancelled
 *     shipped  -> delivered | cancelled
 *     delivered/cancelled = etats terminaux
 *
 *   Autorisations transitions:
 *     pending -> cancelled              : customer-owner | seller-owner | admin
 *     pending -> confirmed              : seller-owner | admin
 *     confirmed -> preparing            : seller-owner | admin
 *     confirmed -> cancelled            : customer-owner | seller-owner | admin
 *     preparing -> shipped              : seller-owner | admin
 *     preparing -> cancelled            : customer-owner | seller-owner | admin
 *     shipped -> delivered              : seller-owner | admin
 *     shipped -> cancelled              : customer-owner | seller-owner | admin
 *
 *   Regle metier (decision cliente, 22/09/2026): tant que la commande
 *   n'est pas livree (expedition comprise), l'acheteur peut annuler
 *   (changement d'avis) ET le vendeur aussi (probleme de logistique,
 *   intemperies, livreur indisponible...). Seul "delivered" verrouille.
 *
 *   A l'annulation: restituer le stock decremente, enregistrer
 *   cancelledBy (derive du JWT via determineActor, jamais du body) et
 *   cancellationReason. Le motif est OBLIGATOIRE quand l'acteur est le
 *   vendeur (422 sinon): le client doit comprendre pourquoi sa commande
 *   n'arrivera pas. Il est facultatif pour le client et l'admin, et il
 *   est repris dans les notifications des deux parties.
 *
 *   Visibilite GET /:reference: customer-owner | seller-owner | owner/admin/staff.
 *   Staff peut consulter une commande, mais ne peut pas la modifier pour
 *   autrui. Ses propres achats conservent les droits normaux d'un client.
 *   Non-autorise -> 404 (pas 403) pour ne pas reveler l'existence d'une
 *   reference a un attaquant qui scrute.
 *
 * Notes pour GitHub Copilot / autocompletion:
 *   - toPublicOrder() inclut le snapshot complet, populate seller (slug,
 *     storeName) pour la vue client; le seller voit aussi ses propres
 *     commandes via le meme shape.
 *   - determineActor(): factorise la decision admin/staff/seller/customer/none.
 */

const Product = require("../models/Product");
const SellerProfile = require("../models/SellerProfile");
const Order = require("../models/Order");
const { ADMIN_OPERATION_ROLES } = require("../models/shared/constants");

const {
  CREATE_ORDER_ALLOWED_FIELDS,
} = require("../validators/orderValidators");
const { CheckoutError, placeOrder, readBasket, orderId } = require("../services/checkout");
const {
  notifyOrderCreated,
  notifyOrderStatusChanged,
} = require("../services/notificationEvents");



// --- Serialisation ---------------------------------------------------------

const serializeSellerRef = (value) => {
  if (!value) return null;
  if (typeof value === "object" && value._id) {
    return {
      id: value._id.toString(),
      slug: value.slug,
      storeName: value.storeName,
    };
  }
  return value.toString ? value.toString() : null;
};

const toPublicOrder = (doc) => ({
  id: doc._id.toString(),
  reference: doc.reference,
  customer: doc.customer ? doc.customer.toString() : null,
  seller: serializeSellerRef(doc.seller),
  status: doc.status,
  paymentMethod: doc.paymentMethod,
  fulfillmentMethod: doc.fulfillmentMethod,
  currency: doc.currency,
  items: (doc.items || []).map((item) => ({
    product: item.product ? item.product.toString() : null,
    productName: item.productName,
    sku: item.sku || "",
    unitPrice: item.unitPrice,
    quantity: item.quantity,
    subtotal: item.subtotal,
  })),
  subtotalAmount: doc.subtotalAmount,
  deliveryFee: doc.deliveryFee,
  totalAmount: doc.totalAmount,
  shippingAddress: {
    street: doc.shippingAddress?.street || "",
    city: doc.shippingAddress?.city || "",
    region: doc.shippingAddress?.region || "",
    country: doc.shippingAddress?.country || "",
    postalCode: doc.shippingAddress?.postalCode || "",
  },
  customerPhone: doc.customerPhone,
  notes: doc.notes || "",
  placedAt: doc.placedAt,
  deliveredAt: doc.deliveredAt,
  cancelledAt: doc.cancelledAt,
  cancelledBy: doc.cancelledBy || "",
  cancellationReason: doc.cancellationReason || "",
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

// --- Helpers metier --------------------------------------------------------

const STATUS_TRANSITIONS = {
  pending: {
    confirmed: ["seller", "admin"],
    cancelled: ["customer", "seller", "admin"],
  },
  confirmed: {
    preparing: ["seller", "admin"],
    cancelled: ["customer", "seller", "admin"],
  },
  preparing: {
    shipped: ["seller", "admin"],
    cancelled: ["customer", "seller", "admin"],
  },
  shipped: {
    delivered: ["seller", "admin"],
    cancelled: ["customer", "seller", "admin"],
  },
  delivered: {},
  cancelled: {},
};

// Retourne l'acteur metier ("customer" | "seller" | "admin" | "staff" | null)
// pour un order donne et un req.
const determineActor = async (order, req) => {
  if (ADMIN_OPERATION_ROLES.includes(req.user.role)) return "admin";
  if (order.customer.equals(req.user._id)) return "customer";
  // Lecture back office uniquement : aucune transition n'autorise staff.
  if (req.user.role === "staff") return "staff";
  // Sinon, verifier s'il est le vendeur owner via son sellerProfile.
  const sp = await SellerProfile.findOne({
    user: req.user._id,
    status: "approved",
  })
    .select("_id")
    .lean();
  if (sp && order.seller.equals(sp._id)) return "seller";
  return null;
};

const checkoutFailure = (error, res, next) => {
  if (error instanceof CheckoutError) {
    return res.status(error.status).json({ success: false, message: error.message, data: null });
  }
  if (error.code === 20 || error.name === "MongoServerSelectionError") {
    return res.status(503).json({
      success: false, message: "Commandes temporairement indisponibles. Conservez votre panier et réessayez.", data: null,
    });
  }
  return next(error);
};

const quote = async (req, res, next) => {
  try {
    if (req.body.accountId && req.body.accountId !== String(req.user?._id)) {
      throw new CheckoutError("Votre compte a changé. Rechargez la page.", 409);
    }
    // Après une réponse perdue, retrouver la commande même si le dernier
    // article vient de partir. Ne jamais chercher dans le compte d'un tiers.
    if (req.user && req.body.attemptId) {
      const found = await Order.findOne({
        _id: orderId(req.user._id, req.body.attemptId), customer: req.user._id,
      }).select("reference").lean();
      if (found) return res.json({ success: true, data: { reference: found.reference } });
    }
    const { quote: prices } = await readBasket(req.body.items);
    return res.json({ success: true, data: { quote: prices } });
  } catch (error) {
    return checkoutFailure(error, res, next);
  }
};

const create = async (req, res, next) => {
  try {
    if (req.body.accountId && req.body.accountId !== String(req.user._id)) {
      throw new CheckoutError("Votre compte a changé. Rechargez la page.", 409);
    }
    const payload = Object.fromEntries(CREATE_ORDER_ALLOWED_FIELDS.map((key) => [key, req.body[key]]));
    const delivery = payload.fulfillmentMethod === "home_delivery";
    if (delivery && (!payload.shippingAddress?.street || !payload.shippingAddress?.city)) {
      throw new CheckoutError("Rue et ville requises pour la livraison.");
    }
    if (payload.paymentMethod !== (delivery ? "cash_on_delivery" : "pay_on_pickup")) {
      throw new CheckoutError("Le mode de paiement ne correspond pas au mode de réception.");
    }
    const { order, created } = await placeOrder(req.user._id, payload);
    if (created) {
      await notifyOrderCreated({ order }).catch(() => {
        console.warn("Notifications création commande indisponibles");
      });
    }
    return res.status(created ? 201 : 200).json({
      success: true, message: created ? "Commande créée" : "Commande déjà enregistrée",
      data: { order: toPublicOrder(order) },
    });
  } catch (error) {
    return checkoutFailure(error, res, next);
  }
};

// --- GET /api/orders/mine --------------------------------------------------

const listMine = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    const skip = (page - 1) * limit;

    const filter = { customer: req.user._id };
    if (req.query.status) filter.status = req.query.status;
    if (req.query.q) filter.reference = { $regex: req.query.q };

    const [items, total] = await Promise.all([
      Order.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .populate("seller", "storeName slug"),
      Order.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: "Liste des commandes",
      data: {
        items: items.map(toPublicOrder),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      },
    });
  } catch (error) {
    return next(error);
  }
};

// --- GET /api/orders/mine/stats -------------------------------------------

const statsMine = async (req, res, next) => {
  try {
    const [stats] = await Order.aggregate([
      { $match: { customer: req.user._id } },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          totalSpent: {
            $sum: {
              $cond: [{ $eq: ["$status", "delivered"] }, "$totalAmount", 0],
            },
          },
          deliveredCount: {
            $sum: {
              $cond: [{ $eq: ["$status", "delivered"] }, 1, 0],
            },
          },
          inProgressCount: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    ["pending", "confirmed", "preparing", "shipped"],
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]);

    return res.status(200).json({
      success: true,
      message: "Statistiques commandes",
      data: {
        stats: {
          totalOrders: stats?.totalOrders || 0,
          totalSpent: stats?.totalSpent || 0,
          deliveredCount: stats?.deliveredCount || 0,
          inProgressCount: stats?.inProgressCount || 0,
          currency: "GNF",
        },
      },
    });
  } catch (error) {
    return next(error);
  }
};

// --- GET /api/orders/seller ------------------------------------------------

const listSeller = async (req, res, next) => {
  try {
    // req.sellerProfile garanti par requireApprovedSeller (sauf admin).
    // Un admin sans sellerProfile sur cette route -> 403 explicite.
    if (!req.sellerProfile) {
      return res.status(403).json({
        success: false,
        message:
          "Cette route est reservee aux vendeurs approuves. Les admins utilisent les routes admin dediees.",
        data: null,
      });
    }

    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    const skip = (page - 1) * limit;

    const filter = { seller: req.sellerProfile._id };
    if (req.query.status) filter.status = req.query.status;

    const [items, total, summary] = await Promise.all([
      Order.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .populate("seller", "storeName slug"),
      Order.countDocuments(filter),
      req.query.summary ? Order.aggregate([
        { $match: { seller: req.sellerProfile._id } },
        { $group: {
          _id: null,
          pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
          delivered: { $sum: { $cond: [{ $eq: ["$status", "delivered"] }, "$totalAmount", 0] } },
        } },
        { $project: { _id: 0 } },
      ]) : null,
    ]);

    return res.status(200).json({
      success: true,
      message: "Liste des commandes vendeur",
      data: {
        items: items.map(toPublicOrder),
        ...(summary ? { summary: summary[0] ?? { pending: 0, delivered: 0 } } : {}),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      },
    });
  } catch (error) {
    return next(error);
  }
};

// --- GET /api/orders/:reference --------------------------------------------

const getByReference = async (req, res, next) => {
  try {
    const order = await Order.findOne({
      reference: req.params.reference,
    }).populate("seller", "storeName slug");

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Commande introuvable",
        data: null,
      });
    }

    const actor = await determineActor(order, req);
    if (!actor) {
      // Non-owner et non-admin: 404 pour ne pas reveler l'existence de
      // la reference a un attaquant qui scrute.
      return res.status(404).json({
        success: false,
        message: "Commande introuvable",
        data: null,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Commande",
      data: { order: toPublicOrder(order) },
    });
  } catch (error) {
    return next(error);
  }
};

// --- PATCH /api/orders/:reference/status -----------------------------------

const updateStatus = async (req, res, next) => {
  try {
    const order = await Order.findOne({ reference: req.params.reference });
    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Commande introuvable",
        data: null,
      });
    }

    const actor = await determineActor(order, req);
    if (!actor) {
      return res.status(404).json({
        success: false,
        message: "Commande introuvable",
        data: null,
      });
    }

    const target = req.body.status;
    const previousStatus = order.status;
    const allowedActors = STATUS_TRANSITIONS[order.status]?.[target];

    // Pas de transition definie -> transition interdite (etat terminal,
    // ou cible non joignable depuis l'etat courant).
    if (!allowedActors) {
      return res.status(422).json({
        success: false,
        message: `Transition interdite: ${order.status} -> ${target}`,
        data: { currentStatus: order.status, targetStatus: target },
      });
    }

    if (!allowedActors.includes(actor)) {
      return res.status(403).json({
        success: false,
        message: "Acces refuse pour cette transition",
        data: null,
      });
    }

    // Effets de bord metier
    if (target === "cancelled") {
      const reason = String(req.body.cancellationReason || "").trim();

      // Motif OBLIGATOIRE quand le vendeur annule: le client doit
      // comprendre pourquoi sa commande n'arrivera pas (decision cliente
      // du 22/09/2026). Facultatif pour le client et l'admin.
      if (actor === "seller" && !reason) {
        return res.status(422).json({
          success: false,
          message:
            "Merci d'indiquer le motif de l'annulation: il sera transmis au client.",
          data: { field: "cancellationReason" },
        });
      }

      order.cancelledAt = new Date();
      // Acteur derive du JWT (determineActor), jamais du body.
      order.cancelledBy = actor;
      order.cancellationReason = reason;
    }
    if (target === "delivered") {
      order.deliveredAt = new Date();
    }

    order.status = target;
    if (target === "cancelled") {
      // Le contrôle de version de la commande décide qui peut rendre le stock.
      // Une erreur en milieu de boucle annule aussi le changement de statut.
      await Order.db.transaction(async (session) => {
        await order.save({ session });
        for (const line of order.items) {
          const restored = await Product.findOneAndUpdate(
            { _id: line.product, seller: order.seller },
            { $inc: { stockQuantity: line.quantity, version: 1 } },
            { session, projection: { _id: 1 } },
          );
          if (!restored) throw new CheckoutError("Article introuvable. Annulation non enregistrée.", 409);
        }
      });
    } else {
      await order.save();
    }

    await notifyOrderStatusChanged({
      order,
      previousStatus,
      actor,
    }).catch(() => {
      console.warn("Notifications statut commande indisponibles");
    });

    // Repopulate seller pour le retour.
    await order.populate("seller", "storeName slug");

    return res.status(200).json({
      success: true,
      message: "Statut commande mis a jour",
      data: { order: toPublicOrder(order) },
    });
  } catch (error) {
    if (error && error.name === "VersionError") {
      return res.status(409).json({
        success: false,
        message: "La commande a ete modifiee entre temps. Rechargez et reessayez.",
        data: null,
      });
    }
    return checkoutFailure(error, res, next);
  }
};

module.exports = {
  create,
  quote,
  listMine,
  statsMine,
  listSeller,
  getByReference,
  updateStatus,
  STATUS_TRANSITIONS,
};
