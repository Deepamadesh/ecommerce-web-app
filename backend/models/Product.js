const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  name: { type: String, required: [true, 'Product name is required'], trim: true, maxlength: 140 },
  description: { type: String, trim: true, default: '', maxlength: 2000 },
  brand: { type: String, trim: true, default: 'ShopEase', maxlength: 60 },
  sku: { type: String, trim: true, default: '', maxlength: 40 },
  price: { type: Number, required: [true, 'Price is required'], min: [0, 'Price must be non-negative'] },
  compareAtPrice: { type: Number, min: 0, default: null },
  stock: { type: Number, default: 0, min: [0, 'Stock cannot be negative'] },
  image: { type: String, trim: true, default: '' },
  images: [{ type: String, trim: true }],
  category: { type: String, required: [true, 'Category is required'], trim: true, index: true },
  tags: [{ type: String, trim: true, lowercase: true }],
  isFeatured: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  soldCount: { type: Number, default: 0, min: 0 },
  avgRating: { type: Number, default: 0, min: 0, max: 5 },
  reviewCount: { type: Number, default: 0, min: 0 }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

productSchema.virtual('discountPercent').get(function () {
  if (this.compareAtPrice && this.compareAtPrice > this.price) {
    return Math.round(((this.compareAtPrice - this.price) / this.compareAtPrice) * 100);
  }
  return 0;
});

productSchema.index({ name: 'text', description: 'text', brand: 'text', category: 'text' });

module.exports = mongoose.model('Product', productSchema);
