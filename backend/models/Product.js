const mongoose = require('mongoose');

const CATEGORIES = [
  'Navratri Special',
  'Wedding & Festive',
  'Cotton Daily',
  'Mirror Work',
  'Designer Silk',
];

const PRODUCT_STATUSES = ['Active', 'Draft', 'Out of Stock'];
const variantSchema = new mongoose.Schema(
  {
    ageGroup: { type: String, required: true, trim: true },
    lengthInches: { type: Number, min: 0 },
    waistInches: { type: Number, min: 0 },
    price: { type: Number, required: true, min: 0 },
    mrp: { type: Number, min: 0 },
    stock: { type: Number, required: true, default: 0, min: 0 },
  },
  { _id: true }
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    title: { type: String, trim: true, default: '' },
    slug: { type: String, unique: true, lowercase: true, trim: true },
    description: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      default: null,
      index: true,
    },
    occasionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Category' }],
    craftIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Category' }],
    subcategory: { type: String, trim: true, default: '' },
    productType: { type: String, trim: true, default: '' },
    fabric: { type: String, trim: true, default: '' },
    color: { type: String, required: true, trim: true },
    pattern: { type: String, trim: true, default: '' },
    workType: { type: String, trim: true, default: '' },
    occasion: { type: String, trim: true, default: '' },
    style: { type: String, trim: true, default: '' },
    washCare: { type: String, trim: true, default: 'Gentle Hand Wash Separately' },
    seoTitle: { type: String, trim: true, default: '' },
    seoDescription: { type: String, trim: true, default: '' },
    tags: [{ type: String, trim: true }],
    searchKeywords: [{ type: String, trim: true }],
    sku: { type: String, trim: true, default: '' },
    price: { type: Number, min: 0 },
    discountPrice: { type: Number, min: 0 },
    totalStock: { type: Number, min: 0, default: 0 },
    status: { type: String, enum: PRODUCT_STATUSES, default: 'Active' },
    images: [
      {
        url: { type: String, required: true },
        public_id: { type: String, default: '' },
      },
    ],
    variants: {
      type: [variantSchema],
      validate: {
        validator: (v) => Array.isArray(v) && v.length > 0,
        message: 'At least one age/size variant is required',
      },
    },
    isFeatured: { type: Boolean, default: false },
    isNewArrival: { type: Boolean, default: false },
    isBestSeller: { type: Boolean, default: false },
    showOnHomepage: { type: Boolean, default: false },
    homepageOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    aiGenerated: { type: Boolean, default: false },
    aiNeedsReview: [{ type: String, trim: true }],
    aiApproved: { type: Boolean, default: false },
  },
  { timestamps: true }
);

productSchema.pre('validate', function (next) {
  if (this.name && !this.slug) {
    const base = this.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    this.slug = `${base}-${Date.now().toString(36).slice(-4)}`;
  }
  if (Array.isArray(this.variants) && this.variants.length > 0) {
    this.totalStock = this.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
    if (this.price === undefined || this.price === null) {
      const prices = this.variants.map((v) => Number(v.price)).filter((n) => !Number.isNaN(n));
      if (prices.length > 0) this.price = Math.min(...prices);
    }
  }
  if (this.status === 'Draft') {
    this.isActive = false;
  } else if (this.status === 'Active' && this.isModified('status')) {
    this.isActive = true;
  }
  next();
});

productSchema.index({
  name: 'text',
  title: 'text',
  description: 'text',
  color: 'text',
  workType: 'text',
  pattern: 'text',
  occasion: 'text',
  tags: 'text',
  searchKeywords: 'text',
});

module.exports = mongoose.model('Product', productSchema);
module.exports.CATEGORIES = CATEGORIES;
module.exports.PRODUCT_STATUSES = PRODUCT_STATUSES;
