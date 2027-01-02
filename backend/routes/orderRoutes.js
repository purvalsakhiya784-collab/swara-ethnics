const express = require('express');
const {
  getStoreConfig,
  getActiveCouponsPublic,
  validateCouponPublic,
  createOrder,
  verifyRazorpayPayment,
  getMyOrders,
  getOrderInvoice,
  submitOrderPayment,
  getOrderPaymentStatus,
  getAllOrdersAdmin,
  getAdminDashboardStats,
  createManualOrderAdmin,
  updateOrderStatusAdmin,
  approveOrderPaymentAdmin,
  rejectOrderPaymentAdmin,
  getEmailDiagnosticsAdmin,
} = require('../controllers/orderController');
const { protect, optionalAuth, adminOnly } = require('../middleware/authMiddleware');
const { getPublicCouponSlider } = require('../controllers/couponSliderController');
const { getPublicPaymentSettings } = require('../controllers/paymentSettingsController');
const { requireTermsAcceptance } = require('../middleware/termsMiddleware');
const { upload } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.get('/config', getStoreConfig);
router.get('/payment-settings', getPublicPaymentSettings);
router.get('/active-coupons', getActiveCouponsPublic);
router.get('/coupon-slider', getPublicCouponSlider);
router.post('/validate-coupon', optionalAuth, validateCouponPublic);
router.post('/', optionalAuth, requireTermsAcceptance, createOrder);
router.post('/razorpay/verify', optionalAuth, requireTermsAcceptance, verifyRazorpayPayment);
router.get('/my-orders', protect, getMyOrders);
router.get('/:id/invoice', protect, getOrderInvoice);
router.post('/:id/submit-payment', protect, requireTermsAcceptance, upload.single('screenshot'), submitOrderPayment);
router.get('/:id/payment-status', protect, getOrderPaymentStatus);
router.get('/admin/stats', protect, adminOnly, getAdminDashboardStats);
router.get('/admin/email-diagnostics', protect, adminOnly, getEmailDiagnosticsAdmin);
router.get('/admin/all', protect, adminOnly, getAllOrdersAdmin);
router.post('/admin/manual', protect, adminOnly, createManualOrderAdmin);
router.put('/admin/:id/status', protect, adminOnly, updateOrderStatusAdmin);
router.put('/admin/:id/approve-payment', protect, adminOnly, approveOrderPaymentAdmin);
router.put('/admin/:id/reject-payment', protect, adminOnly, rejectOrderPaymentAdmin);

module.exports = router;
