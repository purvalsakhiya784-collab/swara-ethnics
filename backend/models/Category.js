const mongoose = require('mongoose');

const CATEGORY_TYPES = ['category', 'occasion', 'craft'];

const normalizeSlug = (value = '') =>
  String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, lowercase: true, trim: true },
    type: {
      type: String,
      enum: CATEGORY_TYPES,
      default: 'category',
      index: true,
    },
    description: { type: String, trim: true, default: '' },
    image: { type: String, trim: true, default: '' },
    imagePublicId: { type: String, trim: true, default: '' },
    parentCategory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      default: null,
    },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

categorySchema.index({ type: 1, slug: 1 }, { unique: true });

categorySchema.pre('validate', function (next) {
  if (this.slug) {
    this.slug = normalizeSlug(this.slug);
  } else if (this.name) {
    this.slug = normalizeSlug(this.name);
  }
  next();
});

module.exports = mongoose.model('Category', categorySchema);
module.exports.CATEGORY_TYPES = CATEGORY_TYPES;
module.exports.normalizeSlug = normalizeSlug;
