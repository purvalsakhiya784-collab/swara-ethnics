const express = require('express');
const {
  getWishlist,
  addToWishlist,
  removeFromWishlist,
  clearWishlist,
} = require('../controllers/wishlistController');
const { protect } = require('../middleware/authMiddleware');
const { requireTermsAcceptance } = require('../middleware/termsMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', getWishlist);
router.post('/:productId', requireTermsAcceptance, addToWishlist);
router.delete('/:productId', requireTermsAcceptance, removeFromWishlist);
router.delete('/', requireTermsAcceptance, clearWishlist);

module.exports = router;
