const express = require('express');
const {
  getActiveAdsPublic,
  trackAdEventPublic,
  getAdsAdmin,
  createAdAdmin,
  updateAdAdmin,
  updateAdStatusAdmin,
  duplicateAdAdmin,
  deleteAdAdmin,
} = require('../controllers/adController');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.get('/active', getActiveAdsPublic);
router.post('/:id/track', trackAdEventPublic);

router.get('/admin/all', protect, adminOnly, getAdsAdmin);
router.post(
  '/admin',
  protect,
  adminOnly,
  upload.fields([
    { name: 'desktopImage', maxCount: 1 },
    { name: 'mobileImage', maxCount: 1 },
  ]),
  createAdAdmin
);
router.put(
  '/admin/:id',
  protect,
  adminOnly,
  upload.fields([
    { name: 'desktopImage', maxCount: 1 },
    { name: 'mobileImage', maxCount: 1 },
  ]),
  updateAdAdmin
);
router.patch('/admin/:id/status', protect, adminOnly, updateAdStatusAdmin);
router.post('/admin/:id/duplicate', protect, adminOnly, duplicateAdAdmin);
router.delete('/admin/:id', protect, adminOnly, deleteAdAdmin);

module.exports = router;
