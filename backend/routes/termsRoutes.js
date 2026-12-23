const express = require('express');
const {
  getPublishedTerms,
  acceptPublishedTerms,
  getAllTermsAdmin,
  createTermsAdmin,
  updateTermsAdmin,
  publishTermsAdmin,
  deleteTermsAdmin,
} = require('../controllers/termsController');
const { protect, adminOnly } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/published', getPublishedTerms);
router.post('/accept', protect, acceptPublishedTerms);

router.get('/admin/all', protect, adminOnly, getAllTermsAdmin);
router.post('/admin', protect, adminOnly, createTermsAdmin);
router.put('/admin/:id', protect, adminOnly, updateTermsAdmin);
router.post('/admin/:id/publish', protect, adminOnly, publishTermsAdmin);
router.delete('/admin/:id', protect, adminOnly, deleteTermsAdmin);

module.exports = router;
