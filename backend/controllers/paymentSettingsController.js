const mongoose = require('mongoose');
const {
  PaymentSettings,
  DEFAULT_PAYMENT_SETTINGS,
} = require('../models/PaymentSettings');
const { isRazorpayEnabled } = require('../config/razorpay');

const getOrCreatePaymentSettings = async () => {
  let doc = await PaymentSettings.findOne({ key: 'default' });
  if (!doc) {
    doc = await PaymentSettings.create({
      key: 'default',
      ...DEFAULT_PAYMENT_SETTINGS,
    });
  }
  return doc;
};

const getEffectivePaymentSettings = async () => {
  const razorpayConfigured = isRazorpayEnabled();
  let doc = null;
  if (
    mongoose.connection.readyState === 1 ||
    PaymentSettings.findOne !== mongoose.Model.findOne
  ) {
    doc = await PaymentSettings.findOne({ key: 'default' }).lean();
  }
  const codEnabled = doc ? Boolean(doc.codEnabled) : DEFAULT_PAYMENT_SETTINGS.codEnabled;
  const whatsappEnabled = doc
    ? Boolean(doc.whatsappEnabled)
    : DEFAULT_PAYMENT_SETTINGS.whatsappEnabled;
  const razorpayEnabled = doc
    ? Boolean(doc.razorpayEnabled) && razorpayConfigured
    : false;

  return {
    codEnabled,
    whatsappEnabled,
    razorpayEnabled,
    razorpayConfigured,
  };
};

const getPublicPaymentSettings = async (req, res, next) => {
  try {
    res.set({
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
    });
    const settings = await getEffectivePaymentSettings();
    res.json(settings);
  } catch (err) {
    next(err);
  }
};

const getAdminPaymentSettings = async (req, res, next) => {
  try {
    const doc = await getOrCreatePaymentSettings();
    const razorpayConfigured = isRazorpayEnabled();
    res.json({
      settings: {
        codEnabled: Boolean(doc.codEnabled),
        whatsappEnabled: Boolean(doc.whatsappEnabled),
        razorpayEnabled: Boolean(doc.razorpayEnabled) && razorpayConfigured,
        updatedAt: doc.updatedAt,
        updatedBy: doc.updatedBy,
      },
      razorpayConfigured,
    });
  } catch (err) {
    next(err);
  }
};

const updateAdminPaymentSettings = async (req, res, next) => {
  try {
    const { codEnabled, whatsappEnabled, razorpayEnabled } = req.body || {};
    const razorpayConfigured = isRazorpayEnabled();

    if (razorpayEnabled === true && !razorpayConfigured) {
      res.status(400);
      return next(
        new Error(
          'Online Payment (Razorpay) cannot be enabled because Razorpay credentials are not configured on the server.'
        )
      );
    }

    const doc = await getOrCreatePaymentSettings();
    if (codEnabled !== undefined) doc.codEnabled = Boolean(codEnabled);
    if (whatsappEnabled !== undefined) doc.whatsappEnabled = Boolean(whatsappEnabled);
    if (razorpayEnabled !== undefined) {
      doc.razorpayEnabled = razorpayConfigured ? Boolean(razorpayEnabled) : false;
    }

    doc.updatedBy = {
      userId: req.user?._id || null,
      name: req.user?.name || 'Admin',
      email: req.user?.email || '',
    };

    await doc.save();

    res.json({
      message: 'Payment settings updated successfully',
      settings: {
        codEnabled: Boolean(doc.codEnabled),
        whatsappEnabled: Boolean(doc.whatsappEnabled),
        razorpayEnabled: Boolean(doc.razorpayEnabled) && razorpayConfigured,
        updatedAt: doc.updatedAt,
        updatedBy: doc.updatedBy,
      },
      razorpayConfigured,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getEffectivePaymentSettings,
  getPublicPaymentSettings,
  getAdminPaymentSettings,
  updateAdminPaymentSettings,
};
