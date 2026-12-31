const mongoose = require('mongoose');

const DEFAULT_SLIDER_SETTINGS = {
  enabled: true,
  tabLabel: '2027 SPECIAL OFFERS',
  campaignTitle: '2027 Special Offers',
  campaignSubtitle: 'Save More, Shop More!',
  yearLabel: '2027',
  promotionalHeading: 'A Little Gift for You!',
  promotionalText: 'SWARA ETHNICS – NEW YEAR SPECIAL',
  ctaButtonText: 'Shop Now & Save',
  ctaButtonUrl: '/shop',
  selectedCouponId: null,
  giftBoxImage: '',
  giftBoxImagePublicId: '',
  promoImage: '',
  promoImagePublicId: '',
  backgroundImage: '',
  backgroundImagePublicId: '',
  backgroundColor: '#4A0D20',
  backgroundSecondaryColor: '#2A0510',
  goldBorderColor: '#D6A33A',
  accentPinkColor: '#F9A8D4',
  glassmorphismEnabled: true,
  glassBlurPx: 18,
  animationType: 'gift-fireworks',
  animationIntensity: 'grand',
  position: 'right',
  showOnDesktop: true,
  showOnMobile: true,
  startDate: null,
  endDate: null,
};

const sliderSettingsSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: true },
    tabLabel: { type: String, trim: true, default: DEFAULT_SLIDER_SETTINGS.tabLabel },
    campaignTitle: { type: String, trim: true, default: DEFAULT_SLIDER_SETTINGS.campaignTitle },
    campaignSubtitle: {
      type: String,
      trim: true,
      default: DEFAULT_SLIDER_SETTINGS.campaignSubtitle,
    },
    yearLabel: { type: String, trim: true, default: DEFAULT_SLIDER_SETTINGS.yearLabel },
    promotionalHeading: {
      type: String,
      trim: true,
      default: DEFAULT_SLIDER_SETTINGS.promotionalHeading,
    },
    promotionalText: {
      type: String,
      trim: true,
      default: DEFAULT_SLIDER_SETTINGS.promotionalText,
    },
    ctaButtonText: { type: String, trim: true, default: DEFAULT_SLIDER_SETTINGS.ctaButtonText },
    ctaButtonUrl: { type: String, trim: true, default: DEFAULT_SLIDER_SETTINGS.ctaButtonUrl },
    selectedCouponId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Coupon',
      default: null,
    },
    giftBoxImage: { type: String, trim: true, default: '' },
    giftBoxImagePublicId: { type: String, trim: true, default: '' },
    promoImage: { type: String, trim: true, default: '' },
    promoImagePublicId: { type: String, trim: true, default: '' },
    backgroundImage: { type: String, trim: true, default: '' },
    backgroundImagePublicId: { type: String, trim: true, default: '' },
    backgroundColor: { type: String, trim: true, default: DEFAULT_SLIDER_SETTINGS.backgroundColor },
    backgroundSecondaryColor: {
      type: String,
      trim: true,
      default: DEFAULT_SLIDER_SETTINGS.backgroundSecondaryColor,
    },
    goldBorderColor: { type: String, trim: true, default: DEFAULT_SLIDER_SETTINGS.goldBorderColor },
    accentPinkColor: { type: String, trim: true, default: DEFAULT_SLIDER_SETTINGS.accentPinkColor },
    glassmorphismEnabled: { type: Boolean, default: true },
    glassBlurPx: { type: Number, min: 0, max: 36, default: 18 },
    animationType: {
      type: String,
      enum: ['gift-fireworks', 'sparkle-glow', 'minimal-fade'],
      default: 'gift-fireworks',
    },
    animationIntensity: {
      type: String,
      enum: ['grand', 'medium', 'subtle'],
      default: 'grand',
    },
    position: {
      type: String,
      enum: ['right', 'left'],
      default: 'right',
    },
    showOnDesktop: { type: Boolean, default: true },
    showOnMobile: { type: Boolean, default: true },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
  },
  { _id: false }
);

const versionSchema = new mongoose.Schema(
  {
    versionNumber: { type: Number, required: true },
    settings: { type: sliderSettingsSchema, required: true },
    publishedAt: { type: Date, default: Date.now },
    publishedBy: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      name: { type: String, default: '' },
      email: { type: String, default: '' },
    },
    note: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const couponSliderConfigSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'default' },
    draft: { type: sliderSettingsSchema, default: () => ({ ...DEFAULT_SLIDER_SETTINGS }) },
    published: { type: sliderSettingsSchema, default: () => ({ ...DEFAULT_SLIDER_SETTINGS }) },
    hasUnpublishedChanges: { type: Boolean, default: false },
    versions: { type: [versionSchema], default: [] },
    lastUpdatedBy: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      name: { type: String, default: '' },
      email: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

const CouponSliderConfig = mongoose.model('CouponSliderConfig', couponSliderConfigSchema);

module.exports = {
  CouponSliderConfig,
  DEFAULT_SLIDER_SETTINGS,
};
