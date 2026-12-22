const express = require('express');
const {
  getStoreConfig,
  validateCouponPublic,
  createOrder,
  verifyRazorpayPayment,
  getMyOrders,
  getAllOrdersAdmin,
  getAdminDashboardStats,
  createManualOrderAdmin,
  updateOrderStatusAdmin,
} = require('../controllers/orderController');
const { protect, optionalAuth, adminOnly } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/config', getStoreConfig);
router.post('/validate-coupon', optionalAuth, validateCouponPublic);
router.post('/', optionalAuth, createOrder);
router.post('/razorpay/verify', optionalAuth, verifyRazorpayPayment);
router.get('/my-orders', protect, getMyOrders);
router.get('/admin/stats', protect, adminOnly, getAdminDashboardStats);
router.get('/admin/all', protect, adminOnly, getAllOrdersAdmin);
router.post('/admin/manual', protect, adminOnly, createManualOrderAdmin);
router.put('/admin/:id/status', protect, adminOnly, updateOrderStatusAdmin);

module.exports = router;
