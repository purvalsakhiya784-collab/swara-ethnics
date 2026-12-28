const express = require('express');
const {
  sendRegistrationOtp,
  verifyRegistrationOtp,
  registerUser,
  verifyEmailOtp,
  resendEmailOtp,
  loginUser,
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

const otpVerifyLimiter = createRateLimiter({
  keyPrefix: 'auth-verify-otp',
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many OTP verification attempts. Please wait a few minutes.',
});

const otpResendLimiter = createRateLimiter({
  keyPrefix: 'auth-resend-otp',
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many OTP resend requests. Please wait a few minutes.',
});

const loginLimiter = createRateLimiter({
  keyPrefix: 'auth-login',
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many login attempts. Please try again shortly.',
});

router.post('/send-registration-otp', otpResendLimiter, sendRegistrationOtp);
router.post('/verify-registration-otp', otpVerifyLimiter, verifyRegistrationOtp);
router.post('/register', registerLimiter, registerUser);
router.post('/verify-email-otp', otpVerifyLimiter, verifyEmailOtp);
router.post('/resend-email-otp', otpResendLimiter, resendEmailOtp);
router.post('/login', loginLimiter, loginUser);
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
