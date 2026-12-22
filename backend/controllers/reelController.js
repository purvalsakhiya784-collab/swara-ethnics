const mongoose = require('mongoose');
const Reel = require('../models/Reel');

const getPublicReels = async (req, res, next) => {
  try {
    const { productId, featured, limit } = req.query;
    const filter = {
      isActive: true,
      $or: [{ isPublished: true }, { isPublished: { $exists: false } }],
    };

    if (productId && mongoose.Types.ObjectId.isValid(productId)) {
      filter.productId = productId;
    }
    if (featured === 'true') {
      filter.isFeatured = true;
    }

    let query = Reel.find(filter)
      .populate('productId', 'name price discountPrice images variants status isActive slug')
      .sort({ sortOrder: 1, createdAt: -1 });

    const max = Number(limit);
    if (max > 0) {
      query = query.limit(max);
    }

    const reels = await query.lean();
    res.json({ reels, total: reels.length });
  } catch (err) {
    next(err);
  }
};

const toggleLikeReel = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400);
      return next(new Error('Invalid reel ID'));
    }

    const reel = await Reel.findById(id);
    if (!reel || !reel.isActive || reel.isPublished === false) {
      res.status(404);
      return next(new Error('Reel not found'));
    }

    if (req.user?._id) {
      const uid = String(req.user._id);
      const idx = (reel.likedBy || []).findIndex((u) => String(u) === uid);
      if (idx >= 0) {
        reel.likedBy.splice(idx, 1);
        reel.likesCount = Math.max(0, (reel.likesCount || 0) - 1);
        await reel.save();
        return res.json({ liked: false, likesCount: reel.likesCount });
      }
      reel.likedBy.push(req.user._id);
    }

    reel.likesCount = (reel.likesCount || 0) + 1;
    await reel.save();
    res.json({ liked: true, likesCount: reel.likesCount });
  } catch (err) {
    next(err);
  }
};

module.exports = { getPublicReels, toggleLikeReel };
