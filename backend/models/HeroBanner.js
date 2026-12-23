const mongoose = require('mongoose');

const heroBannerSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    highlightedText: { type: String, trim: true, default: '' },
    subtitle: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '' },
    buttonText: { type: String, trim: true, default: 'Shop Now' },
    buttonUrl: { type: String, trim: true, default: '/shop' },
    secondaryButtonText: { type: String, trim: true, default: '' },
    secondaryButtonUrl: { type: String, trim: true, default: '' },
    desktopImage: { type: String, trim: true, default: '' },
    desktopImagePublicId: { type: String, trim: true, default: '' },
    mobileImage: { type: String, trim: true, default: '' },
    mobileImagePublicId: { type: String, trim: true, default: '' },
    productImageBadge: { type: String, trim: true, default: 'Family Store Promise' },
    productImageCaption: {
      type: String,
      trim: true,
      default: 'Cash on Delivery & WhatsApp Sizing Help',
    },
    offerCard1Eyebrow: { type: String, trim: true, default: 'Pure Comfort' },
    offerCard1Title: { type: String, trim: true, default: '100% Cotton Inner' },
    offerCard1Body: {
      type: String,
      trim: true,
      default: 'Zero itch lining gentle on delicate skin for long Garba nights.',
    },
    offerCard2Eyebrow: { type: String, trim: true, default: 'Age-Wise Fit' },
    offerCard2Title: { type: String, trim: true, default: '1 to 12 Yrs' },
    offerCard2Body: {
      type: String,
      trim: true,
      default: 'Adjustable drawstring waist & exact lehenga lengths in inches.',
    },
    headingColor: { type: String, trim: true, default: '#FFFBEB' },
    subtitleColor: { type: String, trim: true, default: '#FDE68A' },
    descriptionColor: { type: String, trim: true, default: '#FEF3C7' },
    accentColor: { type: String, trim: true, default: '#FCD34D' },
    bgColor: { type: String, trim: true, default: '#8B1E3F' },
    textAlign: {
      type: String,
      enum: ['left', 'center', 'right'],
      default: 'left',
    },
    verticalPosition: {
      type: String,
      enum: ['top', 'center', 'bottom'],
      default: 'center',
    },
    imagePosition: {
      type: String,
      enum: ['center', 'top', 'bottom'],
      default: 'center',
    },
    overlayColor: { type: String, trim: true, default: '#4A0E20' },
    overlayOpacity: { type: Number, min: 0, max: 1, default: 0.25 },
    autoplay: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
    isDefault: { type: Boolean, default: false },
    defaultKey: { type: String, trim: true, default: '' },
    sortOrder: { type: Number, default: 0 },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('HeroBanner', heroBannerSchema);
