const Category = require('../models/Category');
const Product = require('../models/Product');
const { slugify, isValidObjectId } = require('../utils/helpers');

exports.getCategories = async (req, res, next) => {
  try {
    const categories = await Category.find({ isActive: { $ne: false } }).sort('name');
    // Attach live product counts
    const counts = await Product.aggregate([
      { $match: { isActive: { $ne: false } } },
      { $group: { _id: '$category', count: { $sum: 1 } } }
    ]);
    const countMap = {};
    counts.forEach(c => { countMap[(c._id || '').toLowerCase()] = c.count; });

    const enriched = categories.map(cat => ({
      ...cat.toObject(),
      productCount: countMap[cat.name.toLowerCase()] || 0
    }));
    res.json(enriched);
  } catch (err) {
    next(err);
  }
};

exports.createCategory = async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ message: 'Category name is required.' });
    const slug = slugify(name);
    const existing = await Category.findOne({ $or: [{ name }, { slug }] });
    if (existing) return res.status(409).json({ message: 'Category already exists.' });
    const category = await Category.create({
      name,
      slug,
      description: String(req.body.description || '').trim(),
      image: String(req.body.image || '').trim()
    });
    res.status(201).json(category);
  } catch (err) {
    next(err);
  }
};

exports.updateCategory = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid category ID.' });
    const updates = {};
    if (req.body.name !== undefined) {
      const name = String(req.body.name).trim();
      if (!name) return res.status(400).json({ message: 'Category name cannot be empty.' });
      updates.name = name;
      updates.slug = slugify(name);
    }
    if (req.body.description !== undefined) updates.description = String(req.body.description).trim();
    if (req.body.image !== undefined) updates.image = String(req.body.image).trim();
    if (req.body.isActive !== undefined) updates.isActive = Boolean(req.body.isActive);

    const category = await Category.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!category) return res.status(404).json({ message: 'Category not found.' });
    res.json(category);
  } catch (err) {
    next(err);
  }
};

exports.deleteCategory = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid category ID.' });
    const category = await Category.findByIdAndDelete(req.params.id);
    if (!category) return res.status(404).json({ message: 'Category not found.' });
    res.json({ message: 'Category deleted.' });
  } catch (err) {
    next(err);
  }
};
