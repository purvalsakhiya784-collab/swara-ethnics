const express = require('express');
const {
  getPublicHeroBanners,
  getAdminHeroBanners,
  createHeroBannerAdmin,
  updateHeroBannerAdmin,
  duplicateHeroBannerAdmin,
  reorderHeroBannersAdmin,
  deleteHeroBannerAdmin,
} = require('../controllers/heroBannerController');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.get('/', getPublicHeroBanners);

router.get('/admin', protect, adminOnly, getAdminHeroBanners);
router.put('/admin/reorder', protect, adminOnly, reorderHeroBannersAdmin);
router.post('/admin/:id/duplicate', protect, adminOnly, duplicateHeroBannerAdmin);
router.post(
  '/admin',
  protect,
  adminOnly,
  upload.fields([
    { name: 'desktopImage', maxCount: 1 },
    { name: 'mobileImage', maxCount: 1 },
  ]),
  createHeroBannerAdmin
);
router.put(
  '/admin/:id',
  protect,
  adminOnly,
  upload.fields([
    { name: 'desktopImage', maxCount: 1 },
    { name: 'mobileImage', maxCount: 1 },
  ]),
  updateHeroBannerAdmin
);
router.delete('/admin/:id', protect, adminOnly, deleteHeroBannerAdmin);

module.exports = router;
