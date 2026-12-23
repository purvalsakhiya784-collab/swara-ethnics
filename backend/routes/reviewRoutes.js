const express = require('express');
const {
  getReviews,
  createReview,
  updateMyReview,
  deleteMyReview,
} = require('../controllers/reviewController');
const { protect, optionalAuth } = require('../middleware/authMiddleware');
const { requireTermsAcceptance } = require('../middleware/termsMiddleware');
const { upload } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.get('/', optionalAuth, getReviews);
router.post('/', protect, requireTermsAcceptance, upload.array('images', 4), createReview);
router.put('/:id', protect, requireTermsAcceptance, updateMyReview);
router.delete('/:id', protect, requireTermsAcceptance, deleteMyReview);

module.exports = router;
