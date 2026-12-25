const User = require('../models/User');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Category = require('../models/Category');
const Newsletter = require('../models/Newsletter');
const { isValidObjectId } = require('../utils/helpers');

exports.getDashboardStats = async (req, res, next) => {
  try {
    const [
      totalProducts,
      lowStockProducts,
      outOfStockProducts,
      totalUsers,
      totalOrders,
      totalCategories,
      newsletterCount,
      revenueAgg,
      ordersByStatus,
      recentOrders,
      topProducts
    ] = await Promise.all([
      Product.countDocuments(),
      Product.countDocuments({ stock: { $gt: 0, $lte: 5 } }),
      Product.countDocuments({ stock: 0 }),
      User.countDocuments(),
      Order.countDocuments(),
      Category.countDocuments(),
      Newsletter.countDocuments(),
      Order.aggregate([
        { $match: { status: { $ne: 'cancelled' } } },
        { $group: { _id: null, revenue: { $sum: '$total' }, avgOrder: { $avg: '$total' } } }
      ]),
      Order.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ]),
      Order.find().populate('user', 'name email').sort('-createdAt').limit(6),
      Product.find().sort({ soldCount: -1, avgRating: -1 }).limit(5).select('name price stock soldCount avgRating image category')
    ]);

    const statusCounts = { pending: 0, processing: 0, shipped: 0, delivered: 0, cancelled: 0 };
    ordersByStatus.forEach(s => { if (statusCounts[s._id] !== undefined) statusCounts[s._id] = s.count; });

    // Last 7 days revenue trend
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const dailyAgg = await Order.aggregate([
      { $match: { createdAt: { $gte: sevenDaysAgo }, status: { $ne: 'cancelled' } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          revenue: { $sum: '$total' },
          orders: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    const dailyMap = {};
    dailyAgg.forEach(d => { dailyMap[d._id] = d; });
    const revenueTrend = [];
    for (let i = 0; i < 7; i++) {
      const dt = new Date(sevenDaysAgo);
      dt.setDate(sevenDaysAgo.getDate() + i);
      const key = dt.toISOString().slice(0, 10);
      revenueTrend.push({
        date: key,
        label: dt.toLocaleDateString('en-US', { weekday: 'short' }),
        revenue: Number((dailyMap[key]?.revenue || 0).toFixed(2)),
        orders: dailyMap[key]?.orders || 0
      });
    }

    res.json({
      totalProducts,
      lowStockProducts,
      outOfStockProducts,
      totalUsers,
      totalOrders,
      totalCategories,
      newsletterCount,
      totalRevenue: Number((revenueAgg[0]?.revenue || 0).toFixed(2)),
      avgOrderValue: Number((revenueAgg[0]?.avgOrder || 0).toFixed(2)),
      statusCounts,
      revenueTrend,
      recentOrders,
      topProducts
    });
  } catch (err) {
    next(err);
  }
};

exports.getUsers = async (req, res, next) => {
  try {
    const users = await User.find().select('-password').sort('-createdAt');
    const orderStats = await Order.aggregate([
      { $match: { status: { $ne: 'cancelled' } } },
      { $group: { _id: '$user', orderCount: { $sum: 1 }, totalSpent: { $sum: '$total' } } }
    ]);
    const statsMap = {};
    orderStats.forEach(s => { statsMap[String(s._id)] = s; });

    const enriched = users.map(u => ({
      ...u.toSafeObject(),
      orderCount: statsMap[String(u._id)]?.orderCount || 0,
      totalSpent: Number((statsMap[String(u._id)]?.totalSpent || 0).toFixed(2))
    }));
    res.json(enriched);
  } catch (err) {
    next(err);
  }
};

exports.updateUser = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid user ID.' });
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    if (req.body.role && ['user', 'admin'].includes(req.body.role)) {
      if (user._id.toString() === req.user._id.toString() && req.body.role !== 'admin') {
        return res.status(400).json({ message: 'You cannot remove your own admin role.' });
      }
      user.role = req.body.role;
    }
    if (req.body.isActive !== undefined) {
      if (user._id.toString() === req.user._id.toString() && !req.body.isActive) {
        return res.status(400).json({ message: 'You cannot deactivate your own account.' });
      }
      user.isActive = Boolean(req.body.isActive);
    }
    await user.save();
    res.json(user.toSafeObject());
  } catch (err) {
    next(err);
  }
};

exports.getNewsletterSubscribers = async (req, res, next) => {
  try {
    const subscribers = await Newsletter.find().sort('-createdAt');
    res.json(subscribers);
  } catch (err) {
    next(err);
  }
};
