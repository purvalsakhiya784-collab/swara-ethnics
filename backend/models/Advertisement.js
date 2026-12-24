const mongoose = require('mongoose');

const AD_TYPES = [
  'Homepage Hero Banner',
  'Promotional Banner',
  'Popup Advertisement',
  'Product Advertisement',
  'Category Advertisement',
  'Festival Campaign',
];

const TARGET_PAGES = ['Homepage', 'Shop All', 'Category Page', 'Product Page'];
const DISPLAY_POSITIONS = ['Top', 'Middle', 'Bottom', 'Popup'];
const AD_STATUSES = ['Draft', 'Scheduled', 'Active', 'Paused', 'Expired'];
const PROMOTION_TYPES = [
  'No Discount',
  'Existing Coupon',
  'Existing Offer',
  'Product Discount',
  'Category Discount',
];
const DISPLAY_MODES = ['image-only', 'image-with-overlay'];

const advertisementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    campaignName: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '' },
    desktopImage: { type: String, trim: true, default: '' },
    desktopImagePublicId: { type: String, trim: true, default: '' },
    mobileImage: { type: String, trim: true, default: '' },
    mobileImagePublicId: { type: String, trim: true, default: '' },
    adType: { type: String, enum: AD_TYPES, default: 'Promotional Banner' },
    targetPage: { type: String, enum: TARGET_PAGES, default: 'Homepage' },
    position: { type: String, enum: DISPLAY_POSITIONS, default: 'Top' },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    priority: { type: Number, default: 0 },
    status: { type: String, enum: AD_STATUSES, default: 'Draft', index: true },
    ctaText: { type: String, trim: true, default: 'Shop Now' },
    destinationUrl: { type: String, trim: true, default: '/shop' },
    displayMode: {
      type: String,
      enum: DISPLAY_MODES,
      default: 'image-with-overlay',
    },
    promotionType: {
      type: String,
      enum: PROMOTION_TYPES,
      default: 'No Discount',
    },
    couponId: { type: mongoose.Schema.Types.ObjectId, ref: 'Coupon', default: null },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    popupFrequency: {
      type: String,
      enum: ['once_per_session', 'once_per_day', 'always'],
      default: 'once_per_session',
    },
    impressions: { type: Number, min: 0, default: 0 },
    uniqueImpressions: { type: Number, min: 0, default: 0 },
    clicks: { type: Number, min: 0, default: 0 },
    uniqueClicks: { type: Number, min: 0, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

advertisementSchema.index({ status: 1, targetPage: 1, position: 1, priority: -1 });
advertisementSchema.index({ startDate: 1, endDate: 1 });
advertisementSchema.index({ campaignName: 1 });

module.exports = mongoose.model('Advertisement', advertisementSchema);
module.exports.AD_TYPES = AD_TYPES;
module.exports.TARGET_PAGES = TARGET_PAGES;
module.exports.DISPLAY_POSITIONS = DISPLAY_POSITIONS;
module.exports.AD_STATUSES = AD_STATUSES;
module.exports.PROMOTION_TYPES = PROMOTION_TYPES;
module.exports.DISPLAY_MODES = DISPLAY_MODES;
