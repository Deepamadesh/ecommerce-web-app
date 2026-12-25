const Review = require('../models/Review');
const Product = require('../models/Product');
const { isValidObjectId } = require('../utils/helpers');

async function recalcProductRating(productId) {
  const all = await Review.find({ product: productId });
  const count = all.length;
  const avg = count ? Number((all.reduce((s, r) => s + r.rating, 0) / count).toFixed(1)) : 0;
  await Product.findByIdAndUpdate(productId, { avgRating: avg, reviewCount: count });
  return { avg, count };
}

exports.getReviews = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.productId)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }
    const reviews = await Review.find({ product: req.params.productId }).sort('-createdAt');
    const count = reviews.length;
    const avg = count ? Number((reviews.reduce((s, r) => s + r.rating, 0) / count).toFixed(1)) : 0;
    const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    reviews.forEach(r => { if (breakdown[r.rating] !== undefined) breakdown[r.rating]++; });
    res.json({ reviews, avg, count, breakdown });
  } catch (err) {
    next(err);
  }
};

exports.addReview = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.productId)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }
    const rating = Number(req.body.rating);
    const comment = String(req.body.comment || '').trim();
    const title = String(req.body.title || '').trim();
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ message: 'Rating must be between 1 and 5.' });
    }
    if (!comment) {
      return res.status(400).json({ message: 'Please write a review comment.' });
    }
    const product = await Product.findById(req.params.productId);
    if (!product) return res.status(404).json({ message: 'Product not found.' });

    const existing = await Review.findOne({ product: req.params.productId, user: req.user._id });
    if (existing) {
      return res.status(409).json({ message: 'You have already reviewed this product.' });
    }
    const review = await Review.create({
      product: req.params.productId,
      user: req.user._id,
      userName: req.user.name,
      rating,
      title,
      comment
    });
    const stats = await recalcProductRating(req.params.productId);
    res.status(201).json({ review, ...stats });
  } catch (err) {
    next(err);
  }
};

exports.deleteReview = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid review ID.' });
    }
    const review = await Review.findById(req.params.id);
    if (!review) return res.status(404).json({ message: 'Review not found.' });
    if (review.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not allowed to delete this review.' });
    }
    const productId = review.product;
    await review.deleteOne();
    const stats = await recalcProductRating(productId);
    res.json({ message: 'Review deleted.', ...stats });
  } catch (err) {
    next(err);
  }
};
