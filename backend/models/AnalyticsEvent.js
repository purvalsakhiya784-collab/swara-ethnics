const mongoose = require('mongoose');

const analyticsEventSchema = new mongoose.Schema(
  {
    eventType: {
      type: String,
      enum: ['page_view', 'product_view', 'add_to_cart', 'checkout_start', 'purchase'],
      required: true,
      index: true,
    },
    visitorId: { type: String, required: true, trim: true, index: true },
    sessionId: { type: String, required: true, trim: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    productName: { type: String, trim: true, default: '' },
    path: { type: String, trim: true, default: '/' },
    trafficSource: {
      type: String,
      enum: [
        'Direct',
        'Google Organic',
        'Instagram',
        'Facebook',
        'Social Media',
        'Referral',
        'Other',
      ],
      default: 'Direct',
      index: true,
    },
    utmSource: { type: String, trim: true, default: '' },
    utmMedium: { type: String, trim: true, default: '' },
    utmCampaign: { type: String, trim: true, default: '' },
    dedupeKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true }
);

analyticsEventSchema.index({ eventType: 1, createdAt: -1 });
analyticsEventSchema.index({ createdAt: -1, visitorId: 1 });
analyticsEventSchema.index({ eventType: 1, productId: 1, createdAt: -1 });

module.exports = mongoose.model('AnalyticsEvent', analyticsEventSchema);
