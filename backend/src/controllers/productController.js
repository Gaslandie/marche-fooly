/**
 * Controller: productController
 *
 * Role exact du fichier:
 *   Implemente les 6 endpoints produits:
 *     - listPublic         GET    /api/products                                 (public)
 *     - listByCategory     GET    /api/products/category/:categorySlug          (public, alias REST)
 *     - getBySellerAndSlug GET    /api/products/:sellerSlug/:productSlug        (public)
 *     - create             POST   /api/products                                 (seller approved)
 *     - update             PATCH  /api/products/:id                             (owner OR admin)
 *     - softDelete         DELETE /api/products/:id                             (owner OR admin)
 *
 * Ou il est utilise:
 *   - backend/src/routes/productRoutes.js
 *
 * Chaines de middlewares attendues:
 *   - listPublic, listByCategory, getBySellerAndSlug: publiques.
 *   - create: authenticate + requireApprovedSeller.
 *   - update, softDelete: authenticate.
 *       Le controleur charge le Product, puis branche:
 *         - admin            -> autorise tout
 *         - seller approved  -> verifie ownership (product.seller == sellerProfile._id)
 *         - autre            -> 403
 *
 * Pourquoi pas de requireApprovedSeller sur PATCH/DELETE:
 *   On veut que l'admin puisse modifier/supprimer sans avoir de
 *   SellerProfile. Le controleur fait la verification fine: si l'user
 *   est admin -> OK; sinon, on charge son SellerProfile et on verifie
 *   l'ownership. Cela evite les faux 403 pour les admins.
 *
 * Regles de securite / metier:
 *   - product.seller est TOUJOURS injecte cote serveur depuis
 *     req.sellerProfile (jamais lu depuis req.body).
 *   - currency forcee a "GNF" si non fournie ou si le validator a laisse
 *     passer un cas limite.
 *   - Ownership: comparaison ObjectId via .toString() (les ObjectId ne
 *     sont pas egaux avec ===).
 *   - Category check au POST/PATCH: la categorie cible doit exister ET
 *     etre isActive: true.
 *   - isFeatured: rejete 422 si fourni par un non-admin (cf. decision E
 *     du Jour 18).
 *   - Routes publiques: filtre status IN ["active","out_of_stock"]
 *     pour ne JAMAIS fuiter "draft" ou "archived".
 *   - DELETE = soft-delete (status="archived"), idempotent.
 *   - VersionError de Mongoose (optimisticConcurrency) -> 409 lisible.
 *   - 11000 sur (seller, slug) ou sku -> 409 lisible.
 *
 * Notes pour GitHub Copilot / autocompletion:
 *   - toPublicProduct() detecte si seller/category sont populated et
 *     adapte la sortie en consequence (objet vs string ObjectId).
 *   - escapeRegex() utilise pour ?q= (anti-ReDoS).
 */

const Product = require("../models/Product");
const { publicProducts } = require("../services/publicCatalog");
const Category = require("../models/Category");
const SellerProfile = require("../models/SellerProfile");
const { ADMIN_OPERATION_ROLES } = require("../models/shared/constants");

const {
  CREATE_PRODUCT_ALLOWED_FIELDS,
  UPDATE_PRODUCT_ALLOWED_FIELDS,
  escapeRegex,
} = require("../validators/productValidators");
const {
  ProductImageError,
  markProductImageAttached,
  verifyProductImageForSeller,
} = require("../services/productImageService");

// Helper: serialise le ref soit comme objet (si populated) soit comme
// string ObjectId, soit null. Garde un contrat API stable.
const serializeRef = (value, populatedShape) => {
  if (!value) return null;
  if (typeof value === "object" && value._id && populatedShape) {
    return populatedShape(value);
  }
  return value.toString ? value.toString() : null;
};

const sellerShape = (s) => ({
  id: s._id.toString(),
  slug: s.slug,
  storeName: s.storeName,
});

const categoryShape = (c) => ({
  id: c._id.toString(),
  slug: c.slug,
  name: c.name,
});

const coverImageShape = (coverImage) => {
  if (!coverImage) return null;
  return {
    largeFileId: coverImage.largeFileId?.toString?.() || "",
    thumbFileId: coverImage.thumbFileId?.toString?.() || "",
    largeUrl: coverImage.largeUrl || "",
    thumbUrl: coverImage.thumbUrl || "",
    version: coverImage.version || "",
    width: coverImage.width || 0,
    height: coverImage.height || 0,
    mimeType: coverImage.mimeType || "",
    bytes: coverImage.bytes || 0,
  };
};

const productImageShape = (img) => ({
  url: img.url || "",
  thumbUrl: img.thumbUrl || "",
  largeFileId: img.largeFileId?.toString?.() || "",
  thumbFileId: img.thumbFileId?.toString?.() || "",
  version: img.version || "",
  contentHash: img.contentHash || "",
  width: img.width || 0,
  height: img.height || 0,
  mimeType: img.mimeType || "",
  bytes: img.bytes || 0,
  uploadedAt: img.uploadedAt || null,
  altText: img.altText || "",
  sortOrder: img.sortOrder || 0,
  isPrimary: !!img.isPrimary,
});

const toPublicProduct = (doc) => ({
  id: doc._id.toString(),
  name: doc.name,
  slug: doc.slug,
  shortDescription: doc.shortDescription || "",
  description: doc.description,
  price: doc.price,
  currency: doc.currency,
  stockQuantity: doc.stockQuantity,
  sku: doc.sku || "",
  images: (doc.images || []).map(productImageShape),
  coverImageUrl: doc.coverImageUrl || "",
  coverImage: coverImageShape(doc.coverImage),
  status: doc.status,
  tags: doc.tags || [],
  deliveryFee: doc.deliveryFee || 0,
  isFreeDelivery: !!doc.isFreeDelivery,
  pickupAddress: {
    city: doc.pickupAddress?.city || "",
    region: doc.pickupAddress?.region || "",
    country: doc.pickupAddress?.country || "",
  },
  isFeatured: !!doc.isFeatured,
  category: serializeRef(doc.category, categoryShape),
  seller: serializeRef(doc.seller, sellerShape),
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

// --- Verifications metier reutilisables ------------------------------------

const ensureCategoryActive = async (categoryId) => {
  const cat = await Category.findById(categoryId).select("_id isActive").lean();
  if (!cat) {
    return { ok: false, status: 422, message: "Categorie introuvable" };
  }
  if (!cat.isActive) {
    return { ok: false, status: 422, message: "Categorie inactive" };
  }
  return { ok: true };
};

const mapDuplicateKey = (error) => {
  if (!error || error.code !== 11000) return null;
  const field = Object.keys(error.keyPattern || {})[0] || "name";
  let message;
  if (field === "sku") {
    message = "Ce SKU est deja utilise";
  } else if (field === "slug" || error.keyPattern?.seller) {
    message = "Vous avez deja un produit avec ce nom";
  } else {
    message = "Conflit d'unicite";
  }
  return {
    status: 409,
    body: { success: false, message, data: { field } },
  };
};

const mapVersionError = (error) => {
  if (!error || error.name !== "VersionError") return null;
  return {
    status: 409,
    body: {
      success: false,
      message: "Le produit a ete modifie entre temps. Rechargez et reessayez.",
      data: null,
    },
  };
};

const reject403 = (res) =>
  res.status(403).json({ success: false, message: "Acces refuse", data: null });

const reject404 = (res) =>
  res
    .status(404)
    .json({ success: false, message: "Produit introuvable", data: null });

const applyCoverImagePayload = async (payload, sellerId) => {
  if (!Object.prototype.hasOwnProperty.call(payload, "coverImage")) {
    return null;
  }

  if (!payload.coverImage) {
    payload.coverImage = null;
    payload.coverImageUrl = "";
    return null;
  }

  const coverImage = await verifyProductImageForSeller(
    payload.coverImage,
    sellerId,
  );
  payload.coverImage = coverImage;
  payload.coverImageUrl = coverImage.largeUrl;
  return coverImage;
};

const coverImageFromProductImage = (image) => ({
  largeFileId: image.largeFileId,
  thumbFileId: image.thumbFileId,
  largeUrl: image.url,
  thumbUrl: image.thumbUrl,
  version: image.version,
  contentHash: image.contentHash,
  width: image.width,
  height: image.height,
  mimeType: image.mimeType,
  bytes: image.bytes,
  uploadedAt: image.uploadedAt,
});

const normalizeExternalImage = (image, index) => ({
  url: String(image.url || "").trim(),
  thumbUrl: String(image.thumbUrl || image.url || "").trim(),
  altText: String(image.altText || "").trim().slice(0, 160),
  sortOrder: Number.isInteger(Number(image.sortOrder))
    ? Math.max(0, Number(image.sortOrder))
    : index,
  isPrimary: !!image.isPrimary,
});

const applyProductImagesPayload = async (payload, sellerId) => {
  if (!Object.prototype.hasOwnProperty.call(payload, "images")) {
    return null;
  }

  if (!Array.isArray(payload.images)) {
    throw new ProductImageError("images: tableau attendu.");
  }
  if (payload.images.length > 3) {
    throw new ProductImageError("Maximum 3 images par produit.");
  }
  if (payload.images.length === 0) {
    payload.images = [];
    payload.coverImage = null;
    payload.coverImageUrl = "";
    return [];
  }

  const normalized = [];
  for (const [index, image] of payload.images.entries()) {
    if (image?.largeFileId || image?.fileId || image?.thumbFileId) {
      const verified = await verifyProductImageForSeller(image, sellerId);
      normalized.push({
        url: verified.largeUrl,
        thumbUrl: verified.thumbUrl,
        largeFileId: verified.largeFileId,
        thumbFileId: verified.thumbFileId,
        version: verified.version,
        contentHash: verified.contentHash,
        width: verified.width,
        height: verified.height,
        mimeType: verified.mimeType,
        bytes: verified.bytes,
        uploadedAt: verified.uploadedAt,
        altText: String(image.altText || "").trim().slice(0, 160),
        sortOrder: index,
        isPrimary: index === 0,
      });
      continue;
    }

    normalized.push(normalizeExternalImage(image, index));
  }

  const primaryIndex = normalized.findIndex((image) => image.isPrimary);
  normalized.forEach((image, index) => {
    image.sortOrder = index;
    image.isPrimary = primaryIndex >= 0 ? index === primaryIndex : index === 0;
  });

  const primary = normalized.find((image) => image.isPrimary) || normalized[0];
  payload.images = normalized;
  if (primary.largeFileId && primary.thumbFileId) {
    payload.coverImage = coverImageFromProductImage(primary);
  } else {
    payload.coverImage = null;
  }
  payload.coverImageUrl = primary.url;

  return normalized.filter((image) => image.largeFileId && image.thumbFileId);
};

// --- Listing public --------------------------------------------------------

const listPublic = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    const skip = (page - 1) * limit;

    const filter = await publicProducts({
      category: req.params.categorySlug || req.query.category, seller: req.query.seller,
    });
    if (req.query.id) filter._id = req.query.id;
    if (req.query.slug) filter.slug = req.query.slug;
    if (req.query.q) {
      // Les synonymes sont fixes. Les termes libres restent échappés.
      const words = req.query.q.trim().split(/\s+/).slice(0, 16);
      filter.$and = words.map((word) => {
        const pattern = /^(oignon|ognon)s?$/i.test(word) ? "oi?gnons?"
          : /^(poudre|pourdre)s?$/i.test(word) ? "pou(?:r)?dres?" : escapeRegex(word);
        return { $or: ["name", "slug", "description"].map((field) => ({
          [field]: { $regex: pattern, $options: "i" },
        })) };
      });
    }
    const initial = { ...filter };
    if (req.query.stock) {
      filter.status = "active";
      filter.stockQuantity = { $gt: 0 };
    }
    if (req.query.maxPrice !== undefined) filter.price = { $lte: Number(req.query.maxPrice) };
    const sort = req.query.sort === "price-asc" ? { price: 1, _id: 1 }
      : req.query.sort === "price-desc" ? { price: -1, _id: 1 }
        : { isFeatured: -1, createdAt: -1, _id: -1 };
    const [items, total, bounds, inventory] = await Promise.all([
      Product.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .populate("category", "name slug")
        .populate("seller", "storeName slug"),
      Product.countDocuments(filter),
      req.query.bounds ? Product.aggregate([
        { $match: initial },
        { $group: { _id: null, min: { $min: "$price" }, max: { $max: "$price" } } },
        { $project: { _id: 0 } },
      ]) : null,
      req.query.seller && !req.query.id ? Product.aggregate([
        { $match: initial },
        { $group: { _id: null, stock: { $sum: "$stockQuantity" } } },
      ]) : null,
    ]);

    return res.status(200).json({
      success: true,
      message: "Liste des produits",
      data: {
        items: items.map(toPublicProduct),
        ...(inventory ? { totalStock: inventory[0]?.stock ?? 0 } : {}),
        ...(bounds ? { priceLimits: bounds[0] || { min: 0, max: 0 } } : {}),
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

// Express 5 expose req.query en lecture seule.
const listByCategory = listPublic;

const getBySellerAndSlug = async (req, res, next) => {
  try {
    const product = await Product.findOne({
      ...await publicProducts({ seller: req.params.sellerSlug }),
      slug: req.params.productSlug,
    })
      .populate("category", "name slug")
      .populate("seller", "storeName slug");

    if (!product) return reject404(res);

    return res.status(200).json({
      success: true,
      message: "Produit",
      data: { product: toPublicProduct(product) },
    });
  } catch (error) {
    return next(error);
  }
};

// --- Ecriture (seller + admin) ---------------------------------------------

const create = async (req, res, next) => {
  try {
    // req.sellerProfile garanti par requireApprovedSeller.
    // Pour un admin sans SellerProfile, ce middleware laisse passer ET
    // req.sellerProfile reste undefined. On bloque ici car au MVP, POST
    // est reserve aux vendeurs (decision B).
    if (!req.sellerProfile) {
      return res.status(403).json({
        success: false,
        message: "Seuls les vendeurs approuves peuvent creer un produit",
        data: null,
      });
    }

    // Whitelist stricte: aucune lecture de seller/slug/_id/etc.
    const payload = {};
    for (const field of CREATE_PRODUCT_ALLOWED_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        payload[field] = req.body[field];
      }
    }

    // category check (existence + isActive).
    const catCheck = await ensureCategoryActive(payload.category);
    if (!catCheck.ok) {
      return res.status(catCheck.status).json({
        success: false,
        message: catCheck.message,
        data: null,
      });
    }

    // Forces serveur.
    payload.seller = req.sellerProfile._id;
    payload.currency = "GNF";

    const pendingImages = await applyProductImagesPayload(
      payload,
      req.sellerProfile._id,
    );
    const pendingCoverImage =
      pendingImages === null
        ? await applyCoverImagePayload(payload, req.sellerProfile._id)
        : null;

    const created = await Product.create(payload);
    const imagesToAttach = pendingImages ?? (pendingCoverImage ? [created.coverImage] : []);
    await Promise.all(
      imagesToAttach.map((image) =>
        markProductImageAttached(image, created._id).catch(() => {
          console.warn("Attachement image produit indisponible");
        }),
      ),
    );

    return res.status(201).json({
      success: true,
      message: "Produit cree",
      data: { product: toPublicProduct(created) },
    });
  } catch (error) {
    if (error instanceof ProductImageError) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
        data: null,
      });
    }
    const dup = mapDuplicateKey(error);
    if (dup) return res.status(dup.status).json(dup.body);
    return next(error);
  }
};

const loadOwnSellerProfile = async (user) => {
  if (!user || user.role !== "seller") return null;
  return SellerProfile.findOne({
    user: user._id,
    status: "approved",
  })
    .select("_id")
    .lean();
};

const update = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return reject404(res);

    const isAdmin = ADMIN_OPERATION_ROLES.includes(req.user.role);

    // Ownership pour non-admins.
    if (!isAdmin) {
      const sellerProfile = await loadOwnSellerProfile(req.user);
      if (!sellerProfile) return reject403(res);
      if (product.seller.toString() !== sellerProfile._id.toString()) {
        return reject403(res);
      }
    }

    // L'édition d'une ancienne fiche ne doit pas écraser une vente ou
    // une annulation survenue depuis l'ouverture du formulaire.
    const revision = req.get("if-match");
    if (revision && revision !== '"' + product.updatedAt?.toISOString() + '"') {
      return res.status(412).json({
        success: false, data: null,
        message: "Le produit ou son stock a changé. Rechargez la fiche avant d’enregistrer.",
      });
    }

    // isFeatured: admin-only. Pour un non-admin qui le fournit -> 422.
    if (
      Object.prototype.hasOwnProperty.call(req.body, "isFeatured") &&
      !isAdmin
    ) {
      return res.status(422).json({
        success: false,
        message: "Le champ \"isFeatured\" est reserve aux administrateurs",
        data: null,
      });
    }

    // category change: revalider existence + active.
    if (Object.prototype.hasOwnProperty.call(req.body, "category")) {
      const catCheck = await ensureCategoryActive(req.body.category);
      if (!catCheck.ok) {
        return res.status(catCheck.status).json({
          success: false,
          message: catCheck.message,
          data: null,
        });
      }
    }

    const incoming = { ...req.body };
    const pendingImages = await applyProductImagesPayload(incoming, product.seller);
    const pendingCoverImage =
      pendingImages === null
        ? await applyCoverImagePayload(incoming, product.seller)
        : null;

    // Whitelist effective selon le role.
    const allowed = isAdmin
      ? [...UPDATE_PRODUCT_ALLOWED_FIELDS, "isFeatured"]
      : UPDATE_PRODUCT_ALLOWED_FIELDS;

    for (const field of allowed) {
      if (Object.prototype.hasOwnProperty.call(incoming, field)) {
        product[field] = incoming[field];
      }
    }

    // Securite supplementaire: garantir GNF cote serveur si le validator
    // a laisse passer une valeur (ne devrait pas arriver, defense en
    // profondeur).
    product.currency = "GNF";

    await product.save();
    const imagesToAttach = pendingImages ?? (pendingCoverImage ? [product.coverImage] : []);
    await Promise.all(
      imagesToAttach.map((image) =>
        markProductImageAttached(image, product._id).catch(() => {
          console.warn("Attachement image produit indisponible");
        }),
      ),
    );

    return res.status(200).json({
      success: true,
      message: "Produit mis a jour",
      data: { product: toPublicProduct(product) },
    });
  } catch (error) {
    if (error instanceof ProductImageError) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
        data: null,
      });
    }
    const ver = mapVersionError(error);
    if (ver) return res.status(ver.status).json(ver.body);
    const dup = mapDuplicateKey(error);
    if (dup) return res.status(dup.status).json(dup.body);
    return next(error);
  }
};

const softDelete = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return reject404(res);

    const isAdmin = ADMIN_OPERATION_ROLES.includes(req.user.role);
    if (!isAdmin) {
      const sellerProfile = await loadOwnSellerProfile(req.user);
      if (!sellerProfile) return reject403(res);
      if (product.seller.toString() !== sellerProfile._id.toString()) {
        return reject403(res);
      }
    }

    // Idempotent: si deja archive, retour 200 sans changement.
    if (product.status === "archived") {
      return res.status(200).json({
        success: true,
        message: "Produit deja archive",
        data: { product: toPublicProduct(product) },
      });
    }

    product.status = "archived";
    await product.save();

    return res.status(200).json({
      success: true,
      message: "Produit archive",
      data: { product: toPublicProduct(product) },
    });
  } catch (error) {
    const ver = mapVersionError(error);
    if (ver) return res.status(ver.status).json(ver.body);
    return next(error);
  }
};

module.exports = {
  listPublic,
  listByCategory,
  getBySellerAndSlug,
  create,
  update,
  softDelete,
};
