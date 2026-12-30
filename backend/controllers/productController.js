const mongoose = require('mongoose');
const Product = require('../models/Product');
const Category = require('../models/Category');
const {
  productMatchesCategory,
  syncCategoriesFromProductsIfEmpty,
} = require('../utils/categoryHelpers');
const { uploadProductImages, deleteProductImage } = require('../middleware/uploadMiddleware');

const STANDARD_AGE_GROUP = '8–12 Years';
const ALLOWED_AGE_GROUP_INPUTS = new Set([
  '8–12 Years',
  '8-12 Years',
  '8-12 Yrs',
  '8–12 Yrs',
]);

const AGE_GROUP_ALIASES = {
  '8–12 Years': ['8–12 Years', '8-12 Years', '8-12 Yrs', '8–12 Yrs', '7-8 Yrs', '8-9 Yrs', '8-10 Yrs', '9-10 Yrs', '10-12 Yrs', '11-12 Yrs', '9-12 Yrs'],
  '8-12 Yrs': ['8–12 Years', '8-12 Years', '8-12 Yrs', '8–12 Yrs', '7-8 Yrs', '8-9 Yrs', '8-10 Yrs', '9-10 Yrs', '10-12 Yrs', '11-12 Yrs', '9-12 Yrs'],
};

const normalizeValidatedVariants = (variants) =>
  variants.map((v) => {
    const rawAge = String(v?.ageGroup || STANDARD_AGE_GROUP).trim();
    if (!ALLOWED_AGE_GROUP_INPUTS.has(rawAge)) {
      const err = new Error('Only the 8–12 Years age range is supported');
      err.statusCode = 400;
      throw err;
    }
    return {
      ...(v?._id ? { _id: v._id } : {}),
      ageGroup: STANDARD_AGE_GROUP,
      lengthInches: Number(v.lengthInches) || 0,
      waistInches: Number(v.waistInches) || 0,
      price: Number(v.price),
      mrp: v.mrp ? Number(v.mrp) : undefined,
      stock: Number(v.stock) || 0,
    };
  });

const buildTextTermRegex = (term) => {
  const escaped = String(term || '')
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(escaped, 'i');
};

const STYLE_KEYWORDS = {
  'girls co-ord sets': ['co-ord', 'coord'],
  'dresses & frocks': ['dress', 'frock'],
  'salwar suit sets': ['salwar', 'suit'],
  'indo western sets': ['indo western', 'indo-western'],
  'tops & bottoms': ['top', 'bottom', 'palazzo'],
  'girls jhabla': ['jhabla'],
};

const parseJsonField = (value, fallback) => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const parseStringList = (value) => {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      const parsed = parseJsonField(trimmed, []);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    }
    return trimmed
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
};

const toBoolean = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') return fallback;
  return value === true || value === 'true';
};

const buildOrderedImages = (imageOrder, existingImages, uploadedImages, urlImages) => {
  if (!Array.isArray(imageOrder) || imageOrder.length === 0) {
    return [...(existingImages || []), ...(uploadedImages || []), ...(urlImages || [])];
  }
  const result = [];
  for (const item of imageOrder) {
    if (item?.type === 'existing' && item.url) {
      const match = (existingImages || []).find((img) => img.url === item.url);
      result.push(match || { url: item.url, public_id: item.public_id || '' });
    } else if (item?.type === 'new' && Number.isInteger(item.fileIndex)) {
      const uploaded = uploadedImages?.[item.fileIndex];
      if (uploaded) result.push(uploaded);
    } else if (item?.type === 'uploaded' && item.url) {
      result.push({ url: item.url.trim(), public_id: (item.public_id || '').trim() });
    } else if (item?.type === 'url' && item.url) {
      result.push({ url: item.url.trim(), public_id: '' });
    }
  }
  return result.length > 0
    ? result
    : [...(existingImages || []), ...(uploadedImages || []), ...(urlImages || [])];
};

const getMinPrice = (product) => {
  if (!product.variants || product.variants.length === 0) return 0;
  return Math.min(...product.variants.map((v) => Number(v.price) || 0));
};

const getProducts = async (req, res, next) => {
  try {
    const {
      category,
      ageGroup,
      color,
      minPrice,
      maxPrice,
      inStock,
      featured,
      newArrival,
      onSale,
      style,
      occasion,
      craft,
      homepage,
      search,
      sort = 'newest',
      includeInactive,
    } = req.query;

    const filter = {};
    if (includeInactive !== 'true') {
      filter.isActive = true;
      filter.$and = [
        {
          $or: [{ status: 'Active' }, { status: { $exists: false } }],
        },
      ];
    }

    if (homepage === 'true') {
      filter.showOnHomepage = true;
    }

    if (category) {
      const cats = category.split(',').map((c) => c.trim()).filter(Boolean);
      if (cats.length > 0) {
        const matchedCategories = await Category.find({
          $or: [{ name: { $in: cats } }, { slug: { $in: cats.map((c) => c.toLowerCase()) } }],
        })
          .select('_id name')
          .lean();
        const catIds = matchedCategories.map((c) => c._id);
        const catNames = Array.from(
          new Set([...cats, ...matchedCategories.map((c) => c.name)])
        );
        const catCondition = {
          $or: [
            { category: { $in: catNames } },
            ...(catIds.length > 0 ? [{ categoryId: { $in: catIds } }] : []),
          ],
        };
        if (filter.$and) {
          filter.$and.push(catCondition);
        } else {
          filter.$and = [catCondition];
        }
      }
    }

    if (color) {
      const colors = color.split(',').map((c) => new RegExp(`^${c.trim()}$`, 'i'));
      if (colors.length > 0) filter.color = { $in: colors };
    }

    if (featured === 'true') {
      filter.isFeatured = true;
    }

    if (newArrival === 'true') {
      filter.isNewArrival = true;
    }

    if (style && style.trim()) {
      const normalizedStyle = style.trim().toLowerCase();
      const terms = STYLE_KEYWORDS[normalizedStyle] || [style.trim()];
      const regexes = terms.map(buildTextTermRegex);
      const styleCondition = {
        $or: [
          { category: { $in: regexes } },
          { subcategory: { $in: regexes } },
          { productType: { $in: regexes } },
          { style: { $in: regexes } },
          { name: { $in: regexes } },
          { tags: { $in: regexes } },
          { searchKeywords: { $in: regexes } },
        ],
      };
      if (filter.$and) {
        filter.$and.push(styleCondition);
      } else {
        filter.$and = [styleCondition];
      }
    }

    if (occasion && occasion.trim()) {
      const occRegex = buildTextTermRegex(occasion.trim());
      const occCondition = {
        $or: [
          { category: occRegex },
          { occasion: occRegex },
          { tags: occRegex },
          { searchKeywords: occRegex },
          { name: occRegex },
        ],
      };
      if (filter.$and) {
        filter.$and.push(occCondition);
      } else {
        filter.$and = [occCondition];
      }
    }

    if (craft && craft.trim()) {
      const craftRegex = buildTextTermRegex(craft.trim());
      const craftCondition = {
        $or: [
          { category: craftRegex },
          { workType: craftRegex },
          { fabric: craftRegex },
          { tags: craftRegex },
          { searchKeywords: craftRegex },
          { name: craftRegex },
        ],
      };
      if (filter.$and) {
        filter.$and.push(craftCondition);
      } else {
        filter.$and = [craftCondition];
      }
    }

    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      const searchCondition = {
        $or: [
          { name: regex },
          { title: regex },
          { description: regex },
          { category: regex },
          { subcategory: regex },
          { productType: regex },
          { color: regex },
          { fabric: regex },
          { pattern: regex },
          { workType: regex },
          { occasion: regex },
          { sku: regex },
          { tags: regex },
          { searchKeywords: regex },
        ],
      };
      if (filter.$and) {
        filter.$and.push(searchCondition);
      } else {
        filter.$or = searchCondition.$or;
      }
    }

    const ageList = ageGroup
      ? ageGroup
          .split(',')
          .flatMap((ag) => AGE_GROUP_ALIASES[ag.trim()] || [ag.trim()])
          .filter(Boolean)
      : null;

    const minP = minPrice !== undefined && minPrice !== '' ? Number(minPrice) : null;
    const maxP = maxPrice !== undefined && maxPrice !== '' ? Number(maxPrice) : null;
    const wantInStock = inStock === 'true';

    if (ageList || minP !== null || maxP !== null || wantInStock) {
      const elemMatch = {};
      if (ageList && ageList.length > 0) {
        elemMatch.ageGroup = { $in: ageList };
      }
      if (minP !== null || maxP !== null) {
        elemMatch.price = {};
        if (minP !== null && !Number.isNaN(minP)) elemMatch.price.$gte = minP;
        if (maxP !== null && !Number.isNaN(maxP)) elemMatch.price.$lte = maxP;
      }
      if (wantInStock) {
        elemMatch.stock = { $gt: 0 };
      }
      filter.variants = { $elemMatch: elemMatch };
    }

    const sortOption =
      homepage === 'true' ? { homepageOrder: 1, createdAt: -1 } : { createdAt: -1 };
    let products = await Product.find(filter).sort(sortOption).lean();

    if (onSale === 'true') {
      products = products.filter((p) => {
        const hasBaseDiscount =
          Number(p.discountPrice) > 0 && Number(p.price) > Number(p.discountPrice);
        const hasVariantDiscount = (p.variants || []).some(
          (v) => Number(v.mrp) > Number(v.price)
        );
        return hasBaseDiscount || hasVariantDiscount;
      });
    }

    if (sort === 'price_asc') {
      products.sort((a, b) => getMinPrice(a) - getMinPrice(b));
    } else if (sort === 'price_desc') {
      products.sort((a, b) => getMinPrice(b) - getMinPrice(a));
    }

    res.json({ products, total: products.length });
  } catch (err) {
    next(err);
  }
};

const getPublicCategories = async (req, res, next) => {
  try {
    await syncCategoriesFromProductsIfEmpty();

    const { type, onlyWithProducts } = req.query;
    const filter = { isActive: true };
    if (type && ['category', 'occasion', 'craft'].includes(type)) {
      filter.type = type;
    }

    const [categories, activeProducts] = await Promise.all([
      Category.find(filter)
        .populate('parentCategory', 'name slug')
        .sort({ sortOrder: 1, name: 1 })
        .lean(),
      Product.find({
        isActive: true,
        $or: [{ status: 'Active' }, { status: { $exists: false } }],
      })
        .select('category categoryId occasion occasionIds workType fabric craftIds')
        .lean(),
    ]);

    let enriched = categories.map((cat) => ({
      ...cat,
      productCount: activeProducts.filter((p) => productMatchesCategory(p, cat)).length,
    }));

    if (onlyWithProducts === 'true') {
      enriched = enriched.filter((c) => c.productCount > 0);
    }

    res.json({ categories: enriched });
  } catch (err) {
    next(err);
  }
};

const getProductById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { slug: id };
    const product = await Product.findOne(query);

    if (!product) {
      res.status(404);
      return next(new Error('Product not found'));
    }

    res.json(product);
  } catch (err) {
    next(err);
  }
};

const uploadImages = async (req, res, next) => {
  try {
    if (!req.files || req.files.length === 0) {
      res.status(400);
      return next(new Error('Please select at least one image file to upload'));
    }
    const images = await uploadProductImages(req.files, req);
    res.status(201).json({ images });
  } catch (err) {
    next(err);
  }
};

const deleteUploadedImage = async (req, res, next) => {
  try {
    const publicId = req.body?.public_id || req.query?.public_id;
    if (!publicId) {
      res.status(400);
      return next(new Error('public_id is required'));
    }
    const outcome = await deleteProductImage(publicId);
    res.json({ message: 'Image deleted', public_id: publicId, outcome });
  } catch (err) {
    next(err);
  }
};

const createProduct = async (req, res, next) => {
  try {
    const {
      name,
      title,
      description,
      category,
      categoryId,
      subcategory,
      productType,
      fabric,
      color,
      pattern,
      workType,
      occasion,
      style,
      washCare,
      seoTitle,
      seoDescription,
      sku,
      price,
      discountPrice,
      status,
      isFeatured,
      isNewArrival,
      isBestSeller,
      showOnHomepage,
      homepageOrder,
      isActive,
      aiGenerated,
      aiApproved,
    } = req.body;

    const variants = parseJsonField(req.body.variants, []);
    const imageUrls = parseJsonField(req.body.imageUrls, []);
    const imageOrder = parseJsonField(req.body.imageOrder, null);

    if (!Array.isArray(variants) || variants.length === 0) {
      res.status(400);
      return next(new Error('At least one age/size variant is required'));
    }

    let normalizedVariants;
    try {
      normalizedVariants = normalizeValidatedVariants(variants);
    } catch (validationErr) {
      res.status(validationErr.statusCode || 400);
      return next(validationErr);
    }

    const uploadedImages = await uploadProductImages(req.files, req);
    const urlImages = Array.isArray(imageUrls)
      ? imageUrls
          .filter((u) => typeof u === 'string' && u.trim())
          .map((u) => ({ url: u.trim(), public_id: '' }))
      : [];

    const images = buildOrderedImages(imageOrder, [], uploadedImages, urlImages);
    const resolvedStatus = ['Active', 'Draft', 'Out of Stock'].includes(status)
      ? status
      : isActive === false || isActive === 'false'
      ? 'Draft'
      : 'Active';

    const resolvedIsActive =
      isActive === undefined ? resolvedStatus !== 'Draft' : toBoolean(isActive, true);
    const resolvedShowOnHomepage = toBoolean(showOnHomepage, false);

    if (resolvedShowOnHomepage && (resolvedStatus !== 'Active' || !resolvedIsActive)) {
      res.status(400);
      return next(new Error('Only active products can be displayed on the homepage'));
    }

    let resolvedCategoryName = category;
    let resolvedCategoryId = null;
    if (categoryId && mongoose.Types.ObjectId.isValid(categoryId)) {
      const catDoc = await Category.findById(categoryId).lean();
      if (catDoc) {
        resolvedCategoryId = catDoc._id;
        resolvedCategoryName = catDoc.name;
      }
    } else if (category) {
      const catDoc = await Category.findOne({ name: category.trim() }).lean();
      if (catDoc) {
        resolvedCategoryId = catDoc._id;
        resolvedCategoryName = catDoc.name;
      }
    }

    const occasionIds = parseStringList(req.body.occasionIds).filter((id) =>
      mongoose.Types.ObjectId.isValid(id)
    );
    const craftIds = parseStringList(req.body.craftIds).filter((id) =>
      mongoose.Types.ObjectId.isValid(id)
    );

    const product = await Product.create({
      name,
      title: title || name,
      description,
      category: resolvedCategoryName,
      categoryId: resolvedCategoryId,
      occasionIds,
      craftIds,
      subcategory: subcategory || '',
      productType: productType || '',
      fabric: fabric || '',
      color,
      pattern: pattern || '',
      workType: workType || '',
      occasion: occasion || '',
      style: style || '',
      washCare,
      seoTitle: seoTitle || '',
      seoDescription: seoDescription || '',
      tags: parseStringList(req.body.tags),
      searchKeywords: parseStringList(req.body.searchKeywords),
      sku: sku || '',
      price: price !== undefined && price !== '' ? Number(price) : undefined,
      discountPrice:
        discountPrice !== undefined && discountPrice !== '' ? Number(discountPrice) : undefined,
      status: resolvedStatus,
      variants: normalizedVariants,
      images,
      isFeatured: toBoolean(isFeatured, false),
      isNewArrival: toBoolean(isNewArrival, false),
      isBestSeller: toBoolean(isBestSeller, false),
      showOnHomepage: resolvedShowOnHomepage,
      homepageOrder:
        homepageOrder !== undefined && homepageOrder !== '' ? Number(homepageOrder) || 0 : 0,
      isActive: resolvedIsActive,
      aiGenerated: toBoolean(aiGenerated, false),
      aiNeedsReview: parseStringList(req.body.aiNeedsReview),
      aiApproved: toBoolean(aiApproved, false),
    });

    res.status(201).json(product);
  } catch (err) {
    next(err);
  }
};

const updateProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      res.status(404);
      return next(new Error('Product not found'));
    }

    const {
      name,
      title,
      description,
      category,
      categoryId,
      subcategory,
      productType,
      fabric,
      color,
      pattern,
      workType,
      occasion,
      style,
      washCare,
      seoTitle,
      seoDescription,
      sku,
      price,
      discountPrice,
      status,
      isFeatured,
      isNewArrival,
      isBestSeller,
      showOnHomepage,
      homepageOrder,
      isActive,
      aiGenerated,
      aiApproved,
    } = req.body;

    if (name !== undefined) product.name = name;
    if (title !== undefined) product.title = title;
    if (description !== undefined) product.description = description;
    if (categoryId !== undefined && mongoose.Types.ObjectId.isValid(categoryId)) {
      const catDoc = await Category.findById(categoryId).lean();
      if (catDoc) {
        product.categoryId = catDoc._id;
        product.category = catDoc.name;
      }
    } else if (category !== undefined) {
      product.category = category;
      const catDoc = await Category.findOne({ name: category.trim() }).lean();
      if (catDoc) product.categoryId = catDoc._id;
    }
    if (subcategory !== undefined) product.subcategory = subcategory;
    if (productType !== undefined) product.productType = productType;
    if (fabric !== undefined) product.fabric = fabric;
    if (color !== undefined) product.color = color;
    if (pattern !== undefined) product.pattern = pattern;
    if (req.body.occasionIds !== undefined) {
      product.occasionIds = parseStringList(req.body.occasionIds).filter((id) =>
        mongoose.Types.ObjectId.isValid(id)
      );
    }
    if (req.body.craftIds !== undefined) {
      product.craftIds = parseStringList(req.body.craftIds).filter((id) =>
        mongoose.Types.ObjectId.isValid(id)
      );
    }
    if (workType !== undefined) product.workType = workType;
    if (occasion !== undefined) product.occasion = occasion;
    if (style !== undefined) product.style = style;
    if (washCare !== undefined) product.washCare = washCare;
    if (seoTitle !== undefined) product.seoTitle = seoTitle;
    if (seoDescription !== undefined) product.seoDescription = seoDescription;
    if (req.body.tags !== undefined) product.tags = parseStringList(req.body.tags);
    if (req.body.searchKeywords !== undefined) {
      product.searchKeywords = parseStringList(req.body.searchKeywords);
    }
    if (sku !== undefined) product.sku = sku;
    if (price !== undefined && price !== '') product.price = Number(price);
    if (discountPrice !== undefined) {
      product.discountPrice = discountPrice === '' ? undefined : Number(discountPrice);
    }
    if (status !== undefined && ['Active', 'Draft', 'Out of Stock'].includes(status)) {
      product.status = status;
    }
    if (isFeatured !== undefined) product.isFeatured = toBoolean(isFeatured, false);
    if (isNewArrival !== undefined) product.isNewArrival = toBoolean(isNewArrival, false);
    if (isBestSeller !== undefined) product.isBestSeller = toBoolean(isBestSeller, false);
    if (isActive !== undefined) {
      product.isActive = toBoolean(isActive, true);
      if (status === undefined) {
        product.status = product.isActive ? 'Active' : 'Draft';
      }
    } else if (status !== undefined) {
      product.isActive = product.status !== 'Draft';
    }
    if (homepageOrder !== undefined && homepageOrder !== '') {
      product.homepageOrder = Number(homepageOrder) || 0;
    }
    if (showOnHomepage !== undefined) {
      const nextShow = toBoolean(showOnHomepage, false);
      if (nextShow && (product.status !== 'Active' || !product.isActive)) {
        res.status(400);
        return next(new Error('Only active products can be displayed on the homepage'));
      }
      product.showOnHomepage = nextShow;
    } else if (product.status !== 'Active' || !product.isActive) {
      product.showOnHomepage = false;
    }
    if (aiGenerated !== undefined) product.aiGenerated = toBoolean(aiGenerated, false);
    if (req.body.aiNeedsReview !== undefined) {
      product.aiNeedsReview = parseStringList(req.body.aiNeedsReview);
    }
    if (aiApproved !== undefined) product.aiApproved = toBoolean(aiApproved, false);

    if (req.body.variants !== undefined) {
      const parsedVariants = parseJsonField(req.body.variants, null);
      if (!Array.isArray(parsedVariants) || parsedVariants.length === 0) {
        res.status(400);
        return next(new Error('At least one age/size variant is required'));
      }
      try {
        product.variants = normalizeValidatedVariants(parsedVariants);
      } catch (validationErr) {
        res.status(validationErr.statusCode || 400);
        return next(validationErr);
      }
    }

    const removeImageIds = parseJsonField(req.body.removeImageIds, []);
    if (Array.isArray(removeImageIds) && removeImageIds.length > 0) {
      for (const pubId of removeImageIds) {
        await deleteProductImage(pubId);
      }
      product.images = product.images.filter(
        (img) => !removeImageIds.includes(img.public_id) && !removeImageIds.includes(img.url)
      );
    }

    const keepImages = parseJsonField(req.body.existingImages, null);
    const baseExisting = Array.isArray(keepImages) ? keepImages : product.images;

    const uploadedImages = await uploadProductImages(req.files, req);
    const imageUrls = parseJsonField(req.body.imageUrls, []);
    const urlImages = Array.isArray(imageUrls)
      ? imageUrls
          .filter((u) => typeof u === 'string' && u.trim())
          .map((u) => ({ url: u.trim(), public_id: '' }))
      : [];

    const imageOrder = parseJsonField(req.body.imageOrder, null);
    if (Array.isArray(imageOrder) && imageOrder.length > 0) {
      product.images = buildOrderedImages(imageOrder, baseExisting, uploadedImages, urlImages);
    } else {
      if (Array.isArray(keepImages)) {
        product.images = keepImages;
      }
      if (uploadedImages.length > 0 || urlImages.length > 0) {
        product.images.push(...uploadedImages, ...urlImages);
      }
    }

    const updated = await product.save();
    res.json(updated);
  } catch (err) {
    next(err);
  }
};

const updateHomepageProducts = async (req, res, next) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : null;
    if (!items || items.length === 0) {
      res.status(400);
      return next(new Error('items array is required'));
    }

    const ids = items
      .map((item) => item?.productId)
      .filter((id) => mongoose.Types.ObjectId.isValid(id));

    const products = await Product.find({ _id: { $in: ids } });
    const productMap = new Map(products.map((p) => [String(p._id), p]));

    for (const item of items) {
      const prod = productMap.get(String(item.productId));
      if (!prod) continue;
      const wantShow = Boolean(item.showOnHomepage);
      if (wantShow && (prod.status !== 'Active' || !prod.isActive)) {
        res.status(400);
        return next(
          new Error(`"${prod.name}" is not Active and cannot be displayed on the homepage`)
        );
      }
    }

    const ops = [];
    for (const item of items) {
      const prod = productMap.get(String(item.productId));
      if (!prod) continue;
      ops.push({
        updateOne: {
          filter: { _id: prod._id },
          update: {
            $set: {
              showOnHomepage: Boolean(item.showOnHomepage),
              homepageOrder: Number(item.homepageOrder) || 0,
            },
          },
        },
      });
    }

    if (ops.length > 0) {
      await Product.bulkWrite(ops);
    }

    const updated = await Product.find({}).sort({ homepageOrder: 1, createdAt: -1 }).lean();
    res.json({ products: updated });
  } catch (err) {
    next(err);
  }
};

const deleteProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) {
      res.status(404);
      return next(new Error('Product not found'));
    }

    for (const img of product.images || []) {
      if (img.public_id) {
        await deleteProductImage(img.public_id);
      }
    }

    await product.deleteOne();
    res.json({ message: 'Product deleted successfully' });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getProducts,
  getPublicCategories,
  getProductById,
  uploadImages,
  deleteUploadedImage,
  createProduct,
  updateProduct,
  updateHomepageProducts,
  deleteProduct,
};
