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

const normalizeCategoryKey = (value = '') => Category.normalizeSlug(value);

const findCategoryDuplicate = async ({ type = 'category', name = '', slug = '', excludeId = null }) => {
  const targetNameKey = normalizeCategoryKey(name);
  const targetSlugKey = normalizeCategoryKey(slug || name);
  const candidates = await Category.find({
    type,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  })
    .select('_id name slug type')
    .lean();

  return (
    candidates.find((c) => {
      const cNameKey = normalizeCategoryKey(c.name);
      const cSlugKey = normalizeCategoryKey(c.slug);
      return (
        (targetNameKey && (cNameKey === targetNameKey || cSlugKey === targetNameKey)) ||
        (targetSlugKey && (cSlugKey === targetSlugKey || cNameKey === targetSlugKey))
      );
    }) || null
  );
};

const replaceCommaToken = (raw = '', oldName = '', newName = '') => {
  const tokens = String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && s.toLowerCase() !== oldName.toLowerCase());
  if (newName && !tokens.some((t) => t.toLowerCase() === newName.toLowerCase())) {
    tokens.push(newName);
  }
  return tokens.join(', ');
};

const reassignProductCategory = (product, sourceCat, targetCat) => {
  if (!productMatchesCategory(product, sourceCat)) return false;

  const type = sourceCat.type || 'category';
  if (type === 'occasion') {
    product.occasionIds = Array.from(
      new Set([
        ...(product.occasionIds || []).filter((id) => String(id) !== String(sourceCat._id)),
        targetCat._id,
      ])
    );
    product.occasion = replaceCommaToken(product.occasion, sourceCat.name, targetCat.name);
    if (
      String(product.category || '').trim().toLowerCase() ===
      String(sourceCat.name || '').trim().toLowerCase()
    ) {
      product.category = targetCat.name;
    }
  } else if (type === 'craft') {
    product.craftIds = Array.from(
      new Set([
        ...(product.craftIds || []).filter((id) => String(id) !== String(sourceCat._id)),
        targetCat._id,
      ])
    );
    if (splitTokens(product.workType).includes(String(sourceCat.name || '').trim().toLowerCase())) {
      product.workType = replaceCommaToken(product.workType, sourceCat.name, targetCat.name);
    }
    if (splitTokens(product.fabric).includes(String(sourceCat.name || '').trim().toLowerCase())) {
      product.fabric = replaceCommaToken(product.fabric, sourceCat.name, targetCat.name);
    }
    if (
      String(product.category || '').trim().toLowerCase() ===
      String(sourceCat.name || '').trim().toLowerCase()
    ) {
      product.category = targetCat.name;
    }
  } else {
    product.category = targetCat.name;
    product.categoryId = targetCat._id;
  }

  return true;
};

const buildDuplicateCategoryGroups = (categories = [], products = []) => {
  const groupsMap = new Map();

  for (const cat of categories) {
    const type = cat.type || 'category';
    const key = normalizeCategoryKey(cat.name || cat.slug);
    if (!key) continue;
    const mapKey = `${type}::${key}`;
    if (!groupsMap.has(mapKey)) {
      groupsMap.set(mapKey, {
        key: mapKey,
        type,
        normalizedName: key,
        categories: [],
      });
    }
    const matchingProducts = products
      .filter((p) => productMatchesCategory(p, cat))
      .map((p) => ({
        _id: p._id,
        name: p.name,
        sku: p.sku || '',
        price: p.price,
        image: Array.isArray(p.images) && p.images.length > 0 ? p.images[0] : p.image || '',
      }));

    groupsMap.get(mapKey).categories.push({
      ...cat,
      productCount: matchingProducts.length,
      products: matchingProducts,
    });
  }

  return Array.from(groupsMap.values()).filter((g) => g.categories.length > 1);
};

module.exports = {
  productMatchesCategory,
  syncCategoriesFromProductsIfEmpty,
  normalizeCategoryKey,
  findCategoryDuplicate,
  reassignProductCategory,
  buildDuplicateCategoryGroups,
};
