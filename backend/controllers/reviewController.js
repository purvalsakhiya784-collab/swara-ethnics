const mongoose = require('mongoose');
const Review = require('../models/Review');
const Product = require('../models/Product');
const Order = require('../models/Order');
const { uploadProductImages, deleteProductImage } = require('../middleware/uploadMiddleware');

const INITIAL_REVIEWS = [
  {
    name: 'Priya Patel',
    city: 'Ahmedabad',
    rating: 5,
    productName: 'Navratri Mirror Work Chaniya Choli',
    comment:
      'The cotton lining is super soft and my 6-year-old danced through all nine nights of Garba without any discomfort. The mirror work looks even prettier in person!',
    verified: true,
    verifiedPurchase: true,
    status: 'approved',
  },
  {
    name: 'Neha Shah',
    city: 'Surat',
    rating: 5,
    productName: 'Magenta Collared Girls Co-ord Set',
    comment:
      'Ordered for a family get-together and the stitching quality is boutique-level. The WhatsApp sizing team helped us pick the exact 5-6 Yrs fit.',
    verified: true,
    verifiedPurchase: true,
    status: 'approved',
  },
  {
    name: 'Kavita Joshi',
    city: 'Vadodara',
    rating: 5,
    productName: 'Ivory & Pink Floral Sleeveless Co-ord Set',
    comment:
      'Loved the breathable fabric and vibrant floral print. Arrived neatly packed within 3 days with Cash on Delivery. Already ordering a second set!',
    verified: true,
    verifiedPurchase: true,
    status: 'approved',
  },
];

const sanitizePublicReview = (r) => ({
  _id: r._id,
  userId: r.userId || null,
  productId: r.productId || null,
  name: r.name,
  city: r.city || '',
  rating: r.rating,
  title: r.title || '',
  productName: r.productName || '',
  comment: r.comment,
  images: r.images || [],
  verifiedPurchase: Boolean(r.verifiedPurchase),
  status: r.status || 'approved',
  createdAt: r.createdAt,
});

const getReviews = async (req, res, next) => {
  try {
    const { productId } = req.query;

    if (!productId) {
      const count = await Review.countDocuments();
      if (count === 0) {
        await Review.insertMany(INITIAL_REVIEWS);
      }
      const reviews = await Review.find({
        $or: [{ status: 'approved' }, { status: { $exists: false } }],
      })
        .sort({ createdAt: -1 })
        .lean();

      return res.json({ reviews: reviews.map(sanitizePublicReview) });
    }

    if (!mongoose.Types.ObjectId.isValid(productId)) {
      res.status(400);
      return next(new Error('Invalid product ID'));
    }

    const approvedReviews = await Review.find({
      productId,
      $or: [{ status: 'approved' }, { status: { $exists: false } }],
    })
      .sort({ createdAt: -1 })
      .lean();

    const totalReviews = approvedReviews.length;
    const averageRating =
      totalReviews > 0
        ? Number(
            (
              approvedReviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) /
              totalReviews
            ).toFixed(1)
          )
        : 0;

    let myReview = null;
    if (req.user?._id) {
      const mine = await Review.findOne({
        productId,
        userId: req.user._id,
      }).lean();
      if (mine) {
        myReview = sanitizePublicReview(mine);
      }
    }

    res.json({
      reviews: approvedReviews.map(sanitizePublicReview),
      averageRating,
      totalReviews,
      myReview,
    });
  } catch (err) {
    next(err);
  }
};

const createReview = async (req, res, next) => {
  try {
    if (!req.user?._id) {
      res.status(401);
      return next(new Error('Please sign in to submit a review'));
    }

    const { productId, rating, title, comment, city, productName } = req.body;
    const numericRating = Number(rating);

    if (!numericRating || numericRating < 1 || numericRating > 5) {
      res.status(400);
      return next(new Error('Please select a star rating between 1 and 5'));
    }
    if (!title || !String(title).trim()) {
      res.status(400);
      return next(new Error('Review title is required'));
    }
    if (!comment || !String(comment).trim()) {
      res.status(400);
      return next(new Error('Review description is required'));
    }

    let resolvedProductId = null;
    let resolvedProductName = String(productName || '').trim();
    let verifiedPurchase = false;

    if (productId) {
      if (!mongoose.Types.ObjectId.isValid(productId)) {
        res.status(400);
        return next(new Error('Invalid product ID'));
      }
      const product = await Product.findById(productId).lean();
      if (!product) {
        res.status(404);
        return next(new Error('Product not found'));
      }
      resolvedProductId = product._id;
      resolvedProductName = product.name;

      const existing = await Review.findOne({
        productId: resolvedProductId,
        userId: req.user._id,
      }).lean();
      if (existing) {
        res.status(400);
        return next(new Error('You have already submitted a review for this product'));
      }

      const deliveredOrder = await Order.findOne({
        user: req.user._id,
        orderStatus: 'Delivered',
        'items.product': resolvedProductId,
      }).lean();
      verifiedPurchase = Boolean(deliveredOrder);
    }

    const uploadedImages = req.files?.length
      ? await uploadProductImages(req.files, req)
      : [];

    const review = await Review.create({
      userId: req.user._id,
      productId: resolvedProductId,
      name: req.user.name,
      email: req.user.email,
      city: String(city || '').trim(),
      rating: Math.round(numericRating),
      title: String(title).trim(),
      productName: resolvedProductName || 'Swara Ethnics Outfit',
      comment: String(comment).trim(),
      images: uploadedImages.map((img) => ({
        url: img.url,
        public_id: img.public_id || '',
      })),
      verifiedPurchase,
      verified: verifiedPurchase,
      status: 'pending',
    });

    res.status(201).json({
      review: sanitizePublicReview(review),
      message: 'Review submitted! It will appear publicly after admin approval.',
    });
  } catch (err) {
    if (err?.code === 11000) {
      res.status(400);
      return next(new Error('You have already submitted a review for this product'));
    }
    next(err);
  }
};

const updateMyReview = async (req, res, next) => {
  try {
    const review = await Review.findById(req.params.id);
    if (!review) {
      res.status(404);
      return next(new Error('Review not found'));
    }
    if (!review.userId || String(review.userId) !== String(req.user._id)) {
      res.status(403);
      return next(new Error('You can only edit your own reviews'));
    }

    const { rating, title, comment } = req.body;
    if (rating !== undefined) {
      const n = Number(rating);
      if (n < 1 || n > 5) {
        res.status(400);
        return next(new Error('Rating must be between 1 and 5'));
      }
      review.rating = Math.round(n);
    }
    if (title !== undefined) {
      if (!String(title).trim()) {
        res.status(400);
        return next(new Error('Review title is required'));
      }
      review.title = String(title).trim();
    }
    if (comment !== undefined) {
      if (!String(comment).trim()) {
        res.status(400);
        return next(new Error('Review description is required'));
      }
      review.comment = String(comment).trim();
    }

    review.status = 'pending';
    await review.save();
    res.json({
      review: sanitizePublicReview(review),
      message: 'Review updated and sent for approval.',
    });
  } catch (err) {
    next(err);
  }
};

const deleteMyReview = async (req, res, next) => {
  try {
    const review = await Review.findById(req.params.id);
    if (!review) {
      res.status(404);
      return next(new Error('Review not found'));
    }
    if (!review.userId || String(review.userId) !== String(req.user._id)) {
      res.status(403);
      return next(new Error('You can only delete your own reviews'));
    }

    for (const img of review.images || []) {
      if (img.public_id) {
        await deleteProductImage(img.public_id).catch(() => {});
      }
    }
    await review.deleteOne();
    res.json({ message: 'Review deleted successfully' });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getReviews,
  createReview,
  updateMyReview,
  deleteMyReview,
};
