// npm run test:checkout. Réplica MongoDB local uniquement, base isolée par exécution.
const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const mongoose = require("mongoose");
const { ObjectId } = mongoose.Types;
const dbName = "fooly_test_" + randomBytes(10).toString("hex");
const port = Number(process.env.TEST_MONGO_PORT || 27157);
assert.ok(Number.isInteger(port) && port > 0 && port < 65536);
process.env.MONGODB_URI = "mongodb://127.0.0.1:" + port + "/" + dbName + "?directConnection=true";
process.env.JWT_SECRET = randomBytes(32).toString("hex");
process.env.NOTIFICATION_EMAIL_ENABLED = "false";
const { signAuthToken } = require("../src/utils/jwt");
const Product = require("../src/models/Product");
const Order = require("../src/models/Order");
const Seller = require("../src/models/SellerProfile");
const Category = require("../src/models/Category");
const User = require("../src/models/User");
const events = require("../src/services/notificationEvents");
let notifications = 0;
events.notifyOrderCreated = async () => { notifications += 1; };
events.notifyOrderStatusChanged = async () => {};
const app = require("../src/app");

test("vente et stock sur un réplica local", async t => {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 4000 });
  t.after(async () => {
    try {
      assert.equal(mongoose.connection.name, dbName);
      await mongoose.connection.dropDatabase();
    } finally { await mongoose.disconnect(); }
  });
  await Promise.all([Order.init(), Product.init(), Seller.init(), User.init(), Category.init()]);
  const customer = { _id: new ObjectId(), role: "customer", status: "active" };
  const merchant = { _id: new ObjectId(), role: "seller", status: "active" };
  const seller = new ObjectId();
  const category = new ObjectId();
  await User.collection.insertOne(customer);
  await User.collection.insertOne({ ...merchant, email: "seller@example.test", phone: "+224622330099" });
  await Seller.collection.insertOne({ _id: seller, user: merchant._id, status: "approved", storeName: "Test", slug: "test" });
  await Category.collection.insertOne({ _id: category, name: "Divers", slug: "divers", isActive: true });
  const product = (i) => ({
    _id: new ObjectId(), name: "Produit " + i, slug: "produit-" + i, seller, category,
    status: "active", price: 27000 + i, stockQuantity: 10, deliveryFee: 10000, currency: "GNF",
    version: 0, createdAt: new Date(0),
  });
  const [one, two] = [product(0), product(1)];
  await Product.collection.insertMany([one, two]);
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const request = async (path, body, method = body ? "POST" : "GET") => {
    const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/" + path, {
      method, headers: { "Content-Type": "application/json", Authorization: "Bearer " + signAuthToken(customer) },
      body: JSON.stringify(body),
    });
    return { status: res.status, ...await res.json() };
  };
  assert.equal((await request("health")).status, 200);
  assert.equal((await request("health/live")).status, 200);
  const stock = async (row = one) => (await Product.findById(row._id).lean()).stockQuantity;
  const items = [{ product: String(one._id), quantity: 2 }];
  const checkout = async (lines = items) => {
    const { data } = await request("orders/quote", { items: lines });
    return {
      attemptId: randomUUID(), quoteId: data.quote.home_delivery, items: lines,
      customerPhone: "612345678", paymentMethod: "cash_on_delivery", fulfillmentMethod: "home_delivery",
      shippingAddress: { city: "Sangarédi", street: "Rue test" },
    };
  };
  await t.test("deux envois simultanés, une commande, un seul débit et une notification", async () => {
    const order = await checkout();
    const results = await Promise.all([request("orders", order), request("orders", order)]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 201]);
    const reference = results[0].data.order.reference;
    assert.equal(results[1].data.order.reference, reference);
    assert.equal(results[0].data.order.totalAmount, 64000);
    assert.equal(await stock(), 8);
    assert.equal(notifications, 1);
    assert.equal(await Order.countDocuments(), 1);
    assert.equal((await request("orders/quote", { items, attemptId: order.attemptId })).data.reference, reference);
    assert.equal((await request("orders", { ...order, notes: "autre intention" })).status, 409);
    assert.equal((await request("orders/mine/stats")).data.stats.totalSpent, 0);
  });
  await t.test("deux annulations simultanées, une seule restitution", async () => {
    const order = await checkout();
    const created = await request("orders", order);
    assert.equal(await stock(), 6);
    const cancel = () => request("orders/" + created.data.order.reference + "/status", { status: "cancelled" }, "PATCH");
    const results = await Promise.all([cancel(), cancel()]);
    assert.equal(results.filter(r => r.status === 200).length, 1);
    assert.ok(results.every(r => [200, 409, 422].includes(r.status)));
    assert.equal(await stock(), 8);
  });
  await t.test("une interruption au second produit annule la première réservation", async () => {
    const order = await checkout([...items, { product: String(two._id), quantity: 1 }]);
    const original = Product.updateOne;
    const count = await Order.countDocuments();
    let calls = 0;
    try {
      Product.updateOne = function (...args) {
        if (++calls === 2) throw new Error("interruption simulée");
        return original.apply(this, args);
      };
      assert.equal((await request("orders", order)).status, 500);
      assert.equal(calls, 2);
    } finally { Product.updateOne = original; }
    assert.equal(await stock(), 8);
    assert.equal(await stock(two), 10);
    assert.equal(await Order.countDocuments(), count);
  });
  await t.test("changement de tarif, retrait gratuit et stock épuisé", async () => {
    const stale = await checkout();
    await Product.updateOne({ _id: one._id }, { $inc: { deliveryFee: 1 } });
    assert.equal((await request("orders", stale)).status, 409);
    assert.equal(await stock(), 8);
    const order = await checkout();
    const quote = (await request("orders/quote", { items })).data.quote;
    const pickup = await request("orders", { ...order, fulfillmentMethod: "seller_pickup",
      paymentMethod: "pay_on_pickup", quoteId: quote.seller_pickup });
    assert.equal(pickup.data.order.totalAmount, 54000);
    await Product.updateOne({ _id: one._id }, { $set: { status: "out_of_stock" } });
    assert.equal((await request("orders", { ...order, attemptId: randomUUID() })).status, 422);
    await Product.updateOne({ _id: one._id }, { $set: { status: "active" } });
  });
  await t.test("boutique suspendue ou catégorie masquée, aucun achat ni résultat public", async () => {
    const order = await checkout();
    for (const [model, id, disable, enable] of [
      [Seller, seller, {status: "suspended"}, {status: "approved"}],
      [Category, category, {isActive: false}, {isActive: true}],
    ]) {
      await model.updateOne({ _id: id }, { $set: disable });
      assert.equal((await request("orders", order)).status, 422);
      assert.equal((await request("products")).data.pagination.total, 0);
      assert.equal((await request("products/test/produit-0")).status, 404);
      assert.equal((await request("categories")).data.items[0]?.productCount || 0, 0);
      assert.equal((await request("orders/mine")).data.pagination.total, 3);
      await model.updateOne({ _id: id }, { $set: enable });
    }
    assert.equal(await stock(), 6);
  });
  await t.test("édition vendeur périmée après une vente et changement de compte", async () => {
    const old = await Product.findById(one._id).lean();
    const payload = await checkout();
    assert.equal((await request("orders", { ...payload, accountId: String(merchant._id) })).status, 409);
    assert.equal((await request("orders", payload)).status, 201);
    const edit = await fetch("http://127.0.0.1:" + server.address().port + "/api/products/" + one._id, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + signAuthToken(merchant),
        "If-Match": '"' + old.updatedAt.toISOString() + '"',
      },
      body: JSON.stringify({ stockQuantity: old.stockQuantity }),
    });
    assert.equal(edit.status, 412);
    assert.equal(await stock(), 4);
  });
  await t.test("réservation du dernier stock par deux achats distincts", async () => {
    const basket = [{ product: String(two._id), quantity: 10 }];
    const payload = await checkout(basket);
    const responses = await Promise.all([
      request("orders", payload), request("orders", { ...payload, attemptId: randomUUID() }),
    ]);
    assert.deepEqual(responses.map(r => r.status).sort(), [201, 422]);
    assert.equal(await stock(two), 0);
    const reference = responses.find(r => r.status === 201).data.order.reference;
    const cancel = await request("orders/" + reference + "/status", { status: "cancelled" }, "PATCH");
    assert.equal(cancel.status, 200);
    assert.equal(await stock(two), 10);
  });
  await t.test("une erreur de restitution ne laisse ni annulation ni crédit partiel", async () => {
    const payload = await checkout([...items, { product: String(two._id), quantity: 1 }]);
    const { reference } = (await request("orders", payload)).data.order;
    const original = Product.findOneAndUpdate;
    let calls = 0;
    try {
      Product.findOneAndUpdate = function (...args) {
        if (++calls === 2) throw new Error("restitution interrompue");
        return original.apply(this, args);
      };
      assert.equal((await request("orders/" + reference + "/status", { status: "cancelled" }, "PATCH")).status, 500);
    } finally { Product.findOneAndUpdate = original; }
    assert.equal(calls, 2);
    assert.equal((await Order.findOne({ reference })).status, "pending");
    assert.equal(await stock(), 2);
    assert.equal(await stock(two), 9);
    assert.equal((await request("orders/" + reference + "/status", { status: "cancelled" }, "PATCH")).status, 200);
    assert.equal(await stock(), 4);
    assert.equal(await stock(two), 10);
  });
  await t.test("tri et filtre avant pagination, homonymes et variantes de recherche", async () => {
    const other = new ObjectId();
    await Seller.collection.insertOne({ _id: other, user: new ObjectId(), status: "approved", slug: "autre", storeName: "Autre" });
    const rows = Array.from({ length: 99 }, (_, index) => product(index + 2));
    Object.assign(rows[0], { name: "LAIT EN POURDRE", slug: "lait-en-pourdre" });
    Object.assign(rows[1], { name: "OGNON", slug: "ognon" });
    Object.assign(rows[2], { seller: other, slug: one.slug, name: one.name });
    await Product.collection.insertMany(rows);
    const page = await request("products?limit=100&page=2&sort=price-asc&bounds=1");
    assert.equal(page.data.items.length, 1);
    assert.equal(page.data.items[0].price, 27100);
    assert.equal(page.data.priceLimits.min, 27000);
    assert.equal((await request("products?slug=produit-0")).data.pagination.total, 2);
    assert.equal((await request("products?id=" + rows[2]._id)).data.items[0].seller.slug, "autre");
    for (const word of ["oignon", "lait%20en%20poudre"]) {
      assert.equal((await request("products?q=" + word)).data.pagination.total, 1);
    }
  });
});
