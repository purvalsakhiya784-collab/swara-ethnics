const express = require('express');
const {
  getAdminDashboard,
  getCustomersAdmin,
  getCustomerDetailsAdmin,
  toggleCustomerStatusAdmin,
  deleteCustomerAdmin,
  getCouponsAdmin,
  createCouponAdmin,
  updateCouponAdmin,
  deleteCouponAdmin,
  getInventoryAdmin,
  adjustInventoryAdmin,
  getCategoriesAdmin,
  getDuplicateCategoriesAdmin,
  mergeCategoriesAdmin,
  createCategoryAdmin,
  updateCategoryAdmin,
  reassignCategoryProductsAdmin,
  deleteCategoryAdmin,
  getReviewsAdmin,
  updateReviewAdmin,
  deleteReviewAdmin,
  getWishlistInsightsAdmin,
  getNotificationsAdmin,
  getUnreadNotificationCountAdmin,
  markNotificationReadAdmin,
  markAllNotificationsReadAdmin,
  getReelsAdmin,
  createReelAdmin,
  updateReelAdmin,
  deleteReelAdmin,
  getSettingsAdmin,
  updateSettingsAdmin,
  getAdminProfile,
  updateAdminProfile,
  changeAdminPassword,
  logoutAllAdminSessions,
  updateAdminPreferences,
} = require('../controllers/adminController');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const {
  sendAdminCustomerNotification,
  getAdminNotificationAnalytics,
  getAdminNotificationCampaignDetail,
  deleteAdminNotificationCampaign,
} = require('../controllers/notificationController');
const { uploadReel, upload } = require('../middleware/uploadMiddleware');
const {
  getAdminCouponSlider,
  saveCouponSliderDraft,
  publishCouponSlider,
  cancelCouponSliderDraft,
  restoreCouponSliderVersion,
  uploadCouponSliderImage,
} = require('../controllers/couponSliderController');
const {
  getAdminPaymentSettings,
  updateAdminPaymentSettings,
} = require('../controllers/paymentSettingsController');

const router = express.Router();

router.use(protect, adminOnly);

router.get('/dashboard', getAdminDashboard);

router.get('/customers', getCustomersAdmin);
router.get('/customers/:id', getCustomerDetailsAdmin);
router.put('/customers/:id/status', toggleCustomerStatusAdmin);
router.delete('/customers/:id', deleteCustomerAdmin);

router.get('/coupons', getCouponsAdmin);
router.post('/coupons', createCouponAdmin);
router.put('/coupons/:id', updateCouponAdmin);
router.delete('/coupons/:id', deleteCouponAdmin);

router.get('/inventory', getInventoryAdmin);
router.post('/inventory/adjust', adjustInventoryAdmin);

router.get('/categories', getCategoriesAdmin);
router.get('/categories/duplicates', getDuplicateCategoriesAdmin);
router.post('/categories/merge', mergeCategoriesAdmin);
router.post('/categories', upload.single('image'), createCategoryAdmin);
router.put('/categories/:id', upload.single('image'), updateCategoryAdmin);
router.post('/categories/:id/reassign', reassignCategoryProductsAdmin);
router.delete('/categories/:id', deleteCategoryAdmin);

router.get('/reviews', getReviewsAdmin);
router.put('/reviews/:id', updateReviewAdmin);
router.delete('/reviews/:id', deleteReviewAdmin);

router.get('/wishlist', getWishlistInsightsAdmin);
router.get('/notifications', getNotificationsAdmin);
router.get('/notifications/unread-count', getUnreadNotificationCountAdmin);
router.get('/notifications/analytics', getAdminNotificationAnalytics);
router.post('/notifications/send', sendAdminCustomerNotification);
router.get('/notifications/:id', getAdminNotificationCampaignDetail);
router.delete('/notifications/:id', deleteAdminNotificationCampaign);
router.put('/notifications/read-all', markAllNotificationsReadAdmin);
router.put('/notifications/:id/read', markNotificationReadAdmin);

router.get('/reels', getReelsAdmin);
router.post(
  '/reels',
  uploadReel.fields([
    { name: 'video', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
  ]),
  createReelAdmin
);
router.put(
  '/reels/:id',
  uploadReel.fields([
    { name: 'video', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 },
  ]),
  updateReelAdmin
);
router.delete('/reels/:id', deleteReelAdmin);

router.get('/settings', getSettingsAdmin);
router.put('/settings', updateSettingsAdmin);

router.get('/payment-settings', getAdminPaymentSettings);
router.put('/payment-settings', updateAdminPaymentSettings);

router.get('/coupon-slider', getAdminCouponSlider);
router.put('/coupon-slider/draft', saveCouponSliderDraft);
router.post('/coupon-slider/publish', publishCouponSlider);
router.post('/coupon-slider/cancel-draft', cancelCouponSliderDraft);
router.post('/coupon-slider/restore/:versionId', restoreCouponSliderVersion);
router.post('/coupon-slider/upload-image', upload.single('image'), uploadCouponSliderImage);

router.get('/profile', getAdminProfile);
router.put('/profile', upload.single('avatar'), updateAdminProfile);
router.put('/profile/password', changeAdminPassword);
router.post('/profile/logout-all', logoutAllAdminSessions);
router.put('/profile/preferences', updateAdminPreferences);

module.exports = router;
