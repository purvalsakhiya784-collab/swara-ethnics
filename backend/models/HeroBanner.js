const mongoose = require('mongoose');

const heroBannerSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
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
    headingColor: { type: String, trim: true, default: '#FFFBEB' },
    subtitleColor: { type: String, trim: true, default: '#FDE68A' },
    descriptionColor: { type: String, trim: true, default: '#FEF3C7' },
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
    overlayColor: { type: String, trim: true, default: '#4A0E20' },
    overlayOpacity: { type: Number, min: 0, max: 1, default: 0.65 },
    autoplay: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('HeroBanner', heroBannerSchema);
