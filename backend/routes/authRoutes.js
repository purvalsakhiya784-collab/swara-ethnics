const express = require('express');
const {
  registerUser,
  loginUser,
  googleLogin,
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

const router = express.Router();

router.post('/register', registerUser);
router.post('/login', loginUser);
router.post('/google', googleLogin);
router.get('/profile', protect, getProfile);
router.put('/profile', protect, requireTermsAcceptance, upload.single('avatar'), updateProfile);
router.put('/password', protect, changePassword);
router.put('/address', protect, requireTermsAcceptance, updateAddresses);
router.get('/cart', protect, getCart);
router.put('/cart', protect, requireTermsAcceptance, syncCart);

module.exports = router;
