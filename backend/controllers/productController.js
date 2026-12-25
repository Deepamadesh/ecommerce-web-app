const Product = require('../models/Product');
const { escapeRegex, isValidObjectId } = require('../utils/helpers');

function pickProductFields(body) {
  const allowed = {};
  if (body.name !== undefined) allowed.name = String(body.name).trim();
  if (body.description !== undefined) allowed.description = String(body.description).trim();
  if (body.brand !== undefined) allowed.brand = String(body.brand).trim();
  if (body.sku !== undefined) allowed.sku = String(body.sku).trim();
  if (body.price !== undefined) allowed.price = Number(body.price);
  if (body.compareAtPrice !== undefined && body.compareAtPrice !== '' && body.compareAtPrice !== null) {
    allowed.compareAtPrice = Number(body.compareAtPrice);
  } else if (body.compareAtPrice === '' || body.compareAtPrice === null) {
    allowed.compareAtPrice = null;
  }
  if (body.stock !== undefined) allowed.stock = parseInt(body.stock, 10);
  if (body.image !== undefined) allowed.image = String(body.image).trim();
  if (Array.isArray(body.images)) allowed.images = body.images.map(u => String(u).trim()).filter(Boolean);
  if (body.category !== undefined) allowed.category = String(body.category).trim();
  if (Array.isArray(body.tags)) allowed.tags = body.tags.map(t => String(t).trim().toLowerCase()).filter(Boolean);
  if (typeof body.tags === 'string') {
    allowed.tags = body.tags.split(',').map(t => t.trim().toLowerCase()).filter(Boolean);
  }
  if (body.isFeatured !== undefined) allowed.isFeatured = Boolean(body.isFeatured);
  if (body.isActive !== undefined) allowed.isActive = Boolean(body.isActive);
  return allowed;
}

exports.getProducts = async (req, res, next) => {
  try {
    const {
      category,
      search,
      minPrice,
      maxPrice,
      minRating,
      tag,
      featured,
      inStock,
      includeInactive,
      sort = 'newest',
      page = 1,
      limit = 12
    } = req.query;

    const filter = {};
    if (includeInactive !== 'true') {
      filter.isActive = { $ne: false };
    }
    if (category) filter.category = { $regex: `^${escapeRegex(category.trim())}$`, $options: 'i' };
    if (search) {
      const rx = escapeRegex(search.trim());
      filter.$or = [
        { name: { $regex: rx, $options: 'i' } },
        { description: { $regex: rx, $options: 'i' } },
        { brand: { $regex: rx, $options: 'i' } },
        { category: { $regex: rx, $options: 'i' } },
        { tags: { $regex: rx, $options: 'i' } }
      ];
    }
    if (minPrice !== undefined && minPrice !== '') {
      filter.price = { ...(filter.price || {}), $gte: Number(minPrice) };
    }
    if (maxPrice !== undefined && maxPrice !== '') {
      filter.price = { ...(filter.price || {}), $lte: Number(maxPrice) };
    }
    if (minRating !== undefined && minRating !== '') {
      filter.avgRating = { $gte: Number(minRating) };
    }
    if (tag) filter.tags = tag.trim().toLowerCase();
    if (featured === 'true') filter.isFeatured = true;
    if (inStock === 'true') filter.stock = { $gt: 0 };

    const sortMap = {
      newest: { createdAt: -1 },
      oldest: { createdAt: 1 },
      price_asc: { price: 1 },
      price_desc: { price: -1 },
      rating: { avgRating: -1, reviewCount: -1 },
      popular: { soldCount: -1, avgRating: -1 },
      name_asc: { name: 1 }
    };
    const sortObj = sortMap[sort] || sortMap.newest;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 12));
    const skip = (pageNum - 1) * limitNum;

    const [products, total] = await Promise.all([
      Product.find(filter).sort(sortObj).skip(skip).limit(limitNum),
      Product.countDocuments(filter)
    ]);

    res.json({
      products,
      total,
      page: pageNum,
      limit: limitNum,
      pages: Math.max(1, Math.ceil(total / limitNum))
    });
  } catch (err) {
    next(err);
  }
};

exports.getSuggestions = async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) return res.json([]);
    const rx = escapeRegex(q);
    const items = await Product.find({
      isActive: { $ne: false },
      $or: [
        { name: { $regex: rx, $options: 'i' } },
        { category: { $regex: rx, $options: 'i' } },
        { brand: { $regex: rx, $options: 'i' } }
      ]
    })
      .select('name category price image avgRating')
      .limit(6);
    res.json(items);
  } catch (err) {
    next(err);
  }
};

exports.getProductById = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found.' });
    const related = await Product.find({
      _id: { $ne: product._id },
      category: product.category,
      isActive: { $ne: false }
    })
      .sort({ soldCount: -1, avgRating: -1 })
      .limit(4);
    res.json({ product, related });
  } catch (err) {
    next(err);
  }
};

exports.createProduct = async (req, res, next) => {
  try {
    const data = pickProductFields(req.body);
    if (!data.name) return res.status(400).json({ message: 'Product name is required.' });
    if (Number.isNaN(data.price) || data.price < 0) return res.status(400).json({ message: 'Valid price is required.' });
    if (!data.category) return res.status(400).json({ message: 'Category is required.' });
    if (data.stock !== undefined && (Number.isNaN(data.stock) || data.stock < 0)) {
      return res.status(400).json({ message: 'Stock must be 0 or greater.' });
    }
    const product = await Product.create(data);
    res.status(201).json(product);
  } catch (err) {
    next(err);
  }
};

exports.updateProduct = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }
    const data = pickProductFields(req.body);
    if (data.price !== undefined && (Number.isNaN(data.price) || data.price < 0)) {
      return res.status(400).json({ message: 'Price must be non-negative.' });
    }
    if (data.stock !== undefined && (Number.isNaN(data.stock) || data.stock < 0)) {
      return res.status(400).json({ message: 'Stock must be 0 or greater.' });
    }
    const product = await Product.findByIdAndUpdate(req.params.id, data, {
      new: true,
      runValidators: true
    });
    if (!product) return res.status(404).json({ message: 'Product not found.' });
    res.json(product);
  } catch (err) {
    next(err);
  }
};

exports.deleteProduct = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found.' });
    res.json({ message: 'Product deleted.' });
  } catch (err) {
    next(err);
  }
};
