const mongoose = require('mongoose');

const DEFAULT_PAYMENT_SETTINGS = {
  codEnabled: false,
  whatsappEnabled: true,
  razorpayEnabled: false,
};

const paymentSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: 'default' },
    codEnabled: { type: Boolean, default: DEFAULT_PAYMENT_SETTINGS.codEnabled },
    whatsappEnabled: { type: Boolean, default: DEFAULT_PAYMENT_SETTINGS.whatsappEnabled },
    razorpayEnabled: { type: Boolean, default: DEFAULT_PAYMENT_SETTINGS.razorpayEnabled },
    updatedBy: {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      name: { type: String, default: '' },
      email: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

const PaymentSettings = mongoose.model('PaymentSettings', paymentSettingsSchema);

module.exports = {
  PaymentSettings,
  DEFAULT_PAYMENT_SETTINGS,
};
