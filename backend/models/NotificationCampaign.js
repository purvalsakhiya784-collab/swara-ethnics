const mongoose = require('mongoose');
const { NOTIFICATION_CATEGORIES } = require('./Notification');

const AUDIENCE_TYPES = [
  'All Active Customers',
  'Selected Customers',
  'Customers With Orders',
  'Customers Without Orders',
  'Individual Customer',
];

const notificationCampaignSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    category: {
      type: String,
      enum: NOTIFICATION_CATEGORIES,
      default: 'General',
    },
    audienceType: {
      type: String,
      enum: AUDIENCE_TYPES,
      default: 'All Active Customers',
    },
    targetCustomerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    actionUrl: { type: String, trim: true, default: '' },
    actionLabel: { type: String, trim: true, default: '' },
    totalRecipients: { type: Number, default: 0, min: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

notificationCampaignSchema.index({ createdAt: -1 });

module.exports = mongoose.model('NotificationCampaign', notificationCampaignSchema);
module.exports.AUDIENCE_TYPES = AUDIENCE_TYPES;
