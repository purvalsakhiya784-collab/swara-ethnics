const mongoose = require('mongoose');

const NOTIFICATION_CATEGORIES = [
  'Orders',
  'Payments',
  'Shipping',
  'Offers',
  'Coupons',
  'Account',
  'Announcements',
  'General',
];

const notificationSchema = new mongoose.Schema(
  {
    recipientRole: {
      type: String,
      enum: ['admin', 'customer'],
      default: 'admin',
      index: true,
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    type: {
      type: String,
      enum: ['order', 'return', 'stock', 'review', 'system'],
      default: 'order',
    },
    category: {
      type: String,
      enum: NOTIFICATION_CATEGORIES,
      default: 'General',
      index: true,
    },
    notificationType: {
      type: String,
      enum: ['automatic', 'manual'],
      default: 'automatic',
      index: true,
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    message: { type: String, default: '', trim: true },
    link: { type: String, default: '/admin/orders' },
    actionUrl: { type: String, default: '' },
    actionLabel: { type: String, default: '' },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
    },
    relatedOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
    },
    campaignId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'NotificationCampaign',
      default: null,
      index: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
    eventKey: {
      type: String,
      unique: true,
      sparse: true,
    },
    readBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
  },
  { timestamps: true }
);

notificationSchema.index({ recipientRole: 1, createdAt: -1 });
notificationSchema.index({ customerId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ campaignId: 1, isRead: 1 });

module.exports = mongoose.model('Notification', notificationSchema);
module.exports.NOTIFICATION_CATEGORIES = NOTIFICATION_CATEGORIES;
