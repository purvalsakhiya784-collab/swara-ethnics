const express = require('express');
const {
  registerUser,
  loginUser,
  adminLogin,
  adminForgotPassword,
  adminVerifyResetOtp,
  adminResetPassword,
  customerForgotPassword,
  customerVerifyResetOtp,
  customerResetPassword,
  googleLogin,
  logoutSession,
  getProfile,
  updateProfile,
  changePassword,
  updateAddresses,
  getCart,
  syncCart,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { requireTermsAcceptance } = require('../middleware/termsMiddleware');
const { upload } = require('../middleware/uploadMiddleware');
const { createRateLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

const registerLimiter = createRateLimiter({
  keyPrefix: 'auth-register',
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Too many registration attempts. Please try again in a few minutes.',
});

const loginLimiter = createRateLimiter({
  keyPrefix: 'auth-login',
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many login attempts. Please try again shortly.',
});

const adminResetLimiter = createRateLimiter({
  keyPrefix: 'admin-reset',
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Too many password reset requests. Please wait a few minutes.',
});

const customerResetLimiter = createRateLimiter({
  keyPrefix: 'customer-reset',
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Too many password reset requests. Please wait a few minutes.',
});

router.post('/register', registerLimiter, registerUser);
router.post('/login', loginLimiter, loginUser);
router.post('/forgot-password', customerResetLimiter, customerForgotPassword);
router.post('/verify-reset-otp', customerResetLimiter, customerVerifyResetOtp);
router.post('/reset-password', customerResetLimiter, customerResetPassword);
router.post('/admin/login', loginLimiter, adminLogin);
router.post('/admin/forgot-password', adminResetLimiter, adminForgotPassword);
router.post('/admin/verify-reset-otp', adminResetLimiter, adminVerifyResetOtp);
router.post('/admin/reset-password', adminResetLimiter, adminResetPassword);
router.post('/google', googleLogin);
router.post('/logout', logoutSession);
router.post('/logout-beacon', express.text({ type: '*/*' }), logoutSession);
router.get('/profile', protect, getProfile);
router.put('/profile', protect, requireTermsAcceptance, upload.single('avatar'), updateProfile);
router.put('/password', protect, changePassword);
router.put('/address', protect, requireTermsAcceptance, updateAddresses);
router.get('/cart', protect, getCart);
router.put('/cart', protect, requireTermsAcceptance, syncCart);

module.exports = router;
