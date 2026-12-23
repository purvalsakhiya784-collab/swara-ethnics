const express = require('express');
const {
  getPublishedTerms,
  acceptPublishedTerms,
  syncGuestAcceptance,
  getTermsAcceptancesAdmin,
  updateCustomerTermsAccessAdmin,
  getAllTermsAdmin,
  createTermsAdmin,
  updateTermsAdmin,
  publishTermsAdmin,
  deleteTermsAdmin,
} = require('../controllers/termsController');
const { protect, optionalAuth, adminOnly } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/published', getPublishedTerms);
router.post('/accept', optionalAuth, acceptPublishedTerms);
router.post('/sync-guest', protect, syncGuestAcceptance);

router.get('/admin/acceptances', protect, adminOnly, getTermsAcceptancesAdmin);
router.put('/admin/customers/:userId/access', protect, adminOnly, updateCustomerTermsAccessAdmin);

router.get('/admin/all', protect, adminOnly, getAllTermsAdmin);
router.post('/admin', protect, adminOnly, createTermsAdmin);
router.put('/admin/:id', protect, adminOnly, updateTermsAdmin);
router.post('/admin/:id/publish', protect, adminOnly, publishTermsAdmin);
router.delete('/admin/:id', protect, adminOnly, deleteTermsAdmin);

module.exports = router;
