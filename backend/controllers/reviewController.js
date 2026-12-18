const Review = require('../models/Review');

const INITIAL_REVIEWS = [
  {
    name: 'Priya Patel',
    city: 'Ahmedabad',
    rating: 5,
    productName: 'Navratri Mirror Work Chaniya Choli',
    comment:
      'The cotton lining is super soft and my 6-year-old danced through all nine nights of Garba without any discomfort. The mirror work looks even prettier in person!',
    verified: true,
  },
  {
    name: 'Neha Shah',
    city: 'Surat',
    rating: 5,
    productName: 'Magenta Collared Girls Co-ord Set',
    comment:
      'Ordered for a family get-together and the stitching quality is boutique-level. The WhatsApp sizing team helped us pick the exact 5-6 Yrs fit.',
    verified: true,
  },
  {
    name: 'Kavita Joshi',
    city: 'Vadodara',
    rating: 5,
    productName: 'Ivory & Pink Floral Sleeveless Co-ord Set',
    comment:
      'Loved the breathable fabric and vibrant floral print. Arrived neatly packed within 3 days with Cash on Delivery. Already ordering a second set!',
    verified: true,
  },
  {
    name: 'Hetal Desai',
    city: 'Rajkot',
    rating: 5,
    productName: 'Wine Maroon Collared Girls Co-ord Set',
    comment:
      'Rich colour and very comfortable elasticated waist. My daughter refuses to take it off! Truly dependable family store quality.',
    verified: true,
  },
  {
    name: 'Mansi Mehta',
    city: 'Mumbai',
    rating: 5,
    productName: 'Monochrome Hibiscus Floral Co-ord Set',
    comment:
      'Such a chic and modern print for kids. Zero shrinkage after gentle wash and the fit chart in inches was spot on.',
    verified: true,
  },
  {
    name: 'Krina Trivedi',
    city: 'Gandhinagar',
    rating: 5,
    productName: 'Wedding & Festive Zari Lehenga Set',
    comment:
      'Bought two outfits for my nieces for a cousin’s sangeet. Everyone asked where we got them from—elegant, lightweight, and kid-friendly.',
    verified: true,
  },
];

const getReviews = async (req, res, next) => {
  try {
    const count = await Review.countDocuments();
    if (count === 0) {
      await Review.insertMany(INITIAL_REVIEWS);
    }
    const reviews = await Review.find({}).sort({ createdAt: -1 }).lean();
    res.json({ reviews });
  } catch (err) {
    next(err);
  }
};

const createReview = async (req, res, next) => {
  try {
    const { name, city, rating, productName, comment } = req.body;

    if (!name?.trim() || !city?.trim() || !productName?.trim() || !comment?.trim()) {
      res.status(400);
      return next(new Error('Name, city, product purchased, and review message are required'));
    }

    const numericRating = Math.min(5, Math.max(1, Number(rating) || 5));

    const review = await Review.create({
      name: name.trim(),
      city: city.trim(),
      rating: numericRating,
      productName: productName.trim(),
      comment: comment.trim(),
      verified: true,
    });

    res.status(201).json(review);
  } catch (err) {
    next(err);
  }
};

module.exports = { getReviews, createReview };
