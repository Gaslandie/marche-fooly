const Category = require("../models/Category");
const SellerProfile = require("../models/SellerProfile");
const { PUBLIC_PRODUCT_STATUSES } = require("../validators/productValidators");

// Appliquer les restrictions AVANT les totaux, tris et limites, y compris
// lorsqu'aucun filtre vendeur ou catégorie n'est demandé.
const approvedSellerIds = (slug) => SellerProfile.distinct("_id", {
  status: "approved", ...(slug ? { slug } : {}),
});
const activeCategoryIds = (slug) => Category.distinct("_id", {
  isActive: true, ...(slug ? { slug } : {}),
});

async function publicProducts({ seller, category } = {}) {
  const [sellers, categories] = await Promise.all([approvedSellerIds(seller), activeCategoryIds(category)]);
  return {
    status: { $in: PUBLIC_PRODUCT_STATUSES },
    seller: { $in: sellers },
    category: { $in: categories },
  };
}

module.exports = { publicProducts, approvedSellerIds, activeCategoryIds };
