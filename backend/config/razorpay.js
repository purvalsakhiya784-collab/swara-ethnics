const Razorpay = require('razorpay');

const isRazorpayEnabled = () =>
  process.env.ENABLE_RAZORPAY === 'true' &&
  Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

const getRazorpayInstance = () => {
  if (!isRazorpayEnabled()) return null;
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
};

module.exports = { isRazorpayEnabled, getRazorpayInstance };
