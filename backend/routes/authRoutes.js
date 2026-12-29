const express = require('express');
const {
  loginUser,
  adminLogin,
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

const loginLimiter = createRateLimiter({
  keyPrefix: 'auth-login',
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many login attempts. Please try again shortly.',
});

router.post('/register', (req, res) => {
  res.status(403).json({
    message: 'Public registration is disabled. Please sign in with Google.',
  });
});
router.post('/login', loginLimiter, loginUser);
router.post('/admin/login', loginLimiter, adminLogin);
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
