const mongoose = require('mongoose');
const Wishlist = require('../models/Wishlist');
const Product = require('../models/Product');

const formatWishlistItem = (entry) => ({
  _id: entry._id,
  userId: entry.userId,
  productId: entry.productId?._id || entry.productId,
  product: entry.productId && typeof entry.productId === 'object' ? entry.productId : null,
  createdAt: entry.createdAt,
});

const getWishlist = async (req, res, next) => {
  try {
    const entries = await Wishlist.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .populate('productId')
      .lean();

    const items = entries
      .filter((entry) => entry.productId)
      .map(formatWishlistItem);

    res.json({ items, total: items.length });
  } catch (err) {
    next(err);
  }
};

const addToWishlist = async (req, res, next) => {
  try {
    const { productId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(productId)) {
      res.status(400);
      return next(new Error('Invalid product ID'));
    }

    const product = await Product.findById(productId);
    if (!product) {
      res.status(404);
      return next(new Error('Product not found'));
    }

    const existing = await Wishlist.findOne({
      userId: req.user._id,
      productId,
    })
      .populate('productId')
      .lean();

    if (existing) {
      return res.json({
        item: formatWishlistItem(existing),
        added: false,
        message: 'Product is already in your wishlist',
      });
    }

    let created;
    try {
      created = await Wishlist.create({
        userId: req.user._id,
        productId,
      });
    } catch (err) {
      if (err?.code === 11000) {
        const duplicate = await Wishlist.findOne({
          userId: req.user._id,
          productId,
        })
          .populate('productId')
          .lean();
        return res.json({
          item: duplicate ? formatWishlistItem(duplicate) : null,
          added: false,
          message: 'Product is already in your wishlist',
        });
      }
      throw err;
    }

    const populated = await Wishlist.findById(created._id).populate('productId').lean();
    res.status(201).json({
      item: formatWishlistItem(populated),
      added: true,
      message: 'Added to wishlist',
    });
  } catch (err) {
    next(err);
  }
};

const removeFromWishlist = async (req, res, next) => {
  try {
    const { productId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(productId)) {
      res.status(400);
      return next(new Error('Invalid product ID'));
    }

    await Wishlist.findOneAndDelete({
      userId: req.user._id,
      productId,
    });

    res.json({
      message: 'Removed from wishlist',
      productId,
    });
  } catch (err) {
    next(err);
  }
};

const clearWishlist = async (req, res, next) => {
  try {
    await Wishlist.deleteMany({ userId: req.user._id });
    res.json({ message: 'Wishlist cleared' });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getWishlist,
  addToWishlist,
  removeFromWishlist,
  clearWishlist,
};
