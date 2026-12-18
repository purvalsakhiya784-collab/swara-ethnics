const express = require('express');
const {
  getProducts,
  getProductById,
  uploadImages,
  deleteUploadedImage,
  createProduct,
  updateProduct,
  deleteProduct,
} = require('../controllers/productController');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const { upload } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.get('/', getProducts);
router.post('/upload', protect, adminOnly, upload.array('images', 10), uploadImages);
router.delete('/upload', protect, adminOnly, deleteUploadedImage);
router.get('/:id', getProductById);
router.post('/', protect, adminOnly, upload.array('images', 10), createProduct);
router.put('/:id', protect, adminOnly, upload.array('images', 10), updateProduct);
router.delete('/:id', protect, adminOnly, deleteProduct);

module.exports = router;
