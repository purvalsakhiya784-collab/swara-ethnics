const Category = require('../models/Category');
const Product = require('../models/Product');

const splitTokens = (val = '') =>
  String(val || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

const productMatchesCategory = (product, cat) => {
  const catId = String(cat._id);
  const catName = String(cat.name || '').trim().toLowerCase();
  const type = cat.type || 'category';

  if (type === 'occasion') {
    if ((product.occasionIds || []).some((id) => String(id) === catId)) return true;
    const occTokens = splitTokens(product.occasion);
    if (occTokens.includes(catName)) return true;
    return String(product.category || '').trim().toLowerCase() === catName;
  }

  if (type === 'craft') {
    if ((product.craftIds || []).some((id) => String(id) === catId)) return true;
    const craftTokens = [
      ...splitTokens(product.workType),
      ...splitTokens(product.fabric),
    ];
    if (craftTokens.includes(catName)) return true;
    return String(product.category || '').trim().toLowerCase() === catName;
  }

  if (product.categoryId && String(product.categoryId) === catId) return true;
  return String(product.category || '').trim().toLowerCase() === catName;
};

/**
 * Syncs missing initial Category records ONLY from actual existing products
 * when the Category collection is empty (never creates unsupported fake categories).
 */
const syncCategoriesFromProductsIfEmpty = async () => {
  const count = await Category.countDocuments();
  if (count > 0) return;

  const products = await Product.find()
    .select('category occasion workType fabric')
    .lean();
  if (products.length === 0) return;

  const seen = new Set();
  const toInsert = [];
  let order = 1;

  for (const p of products) {
    const catName = String(p.category || '').trim();
    if (catName && !seen.has(`category:${catName.toLowerCase()}`)) {
      seen.add(`category:${catName.toLowerCase()}`);
      toInsert.push({ name: catName, type: 'category', sortOrder: order++, isActive: true });
    }
    for (const occ of String(p.occasion || '').split(',').map((s) => s.trim()).filter(Boolean)) {
      if (!seen.has(`occasion:${occ.toLowerCase()}`)) {
        seen.add(`occasion:${occ.toLowerCase()}`);
        toInsert.push({ name: occ, type: 'occasion', sortOrder: order++, isActive: true });
      }
    }
    for (const cr of [
      ...String(p.workType || '').split(','),
      ...String(p.fabric || '').split(','),
    ]
      .map((s) => s.trim())
      .filter(Boolean)) {
      if (!seen.has(`craft:${cr.toLowerCase()}`)) {
        seen.add(`craft:${cr.toLowerCase()}`);
        toInsert.push({ name: cr, type: 'craft', sortOrder: order++, isActive: true });
      }
    }
  }

  if (toInsert.length > 0) {
    await Category.insertMany(toInsert, { ordered: false }).catch(() => {});
  }
};

module.exports = {
  productMatchesCategory,
  syncCategoriesFromProductsIfEmpty,
};
