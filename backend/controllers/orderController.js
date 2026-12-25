const Order = require('../models/Order');
const Product = require('../models/Product');
const { sendOrderConfirmation, sendStatusUpdate } = require('../utils/email');
const { isValidObjectId } = require('../utils/helpers');

const VALID_STATUSES = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];
const FREE_SHIPPING_THRESHOLD = 75;
const STANDARD_SHIPPING_FEE = 7.99;
const EXPRESS_SHIPPING_FEE = 14.99;
const TAX_RATE = 0.08;

exports.placeOrder = async (req, res, next) => {
  const decremented = [];
  try {
    const { items, shippingAddress, paymentMethod = 'card_test', deliveryMethod = 'standard', notes = '', transactionId = '' } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Your cart is empty.' });
    }
    if (!shippingAddress || !shippingAddress.street || !shippingAddress.city || !shippingAddress.state || !shippingAddress.zip) {
      return res.status(400).json({ message: 'Please provide a complete shipping address.' });
    }

    let subtotal = 0;
    const orderItems = [];

    // Atomically decrement stock for each item; rollback all on any failure
    for (const item of items) {
      const qty = parseInt(item.qty, 10);
      if (!item.productId || !isValidObjectId(item.productId) || Number.isNaN(qty) || qty < 1) {
        throw Object.assign(new Error('Invalid item or quantity in cart.'), { statusCode: 400 });
      }
      const updatedProduct = await Product.findOneAndUpdate(
        { _id: item.productId, stock: { $gte: qty }, isActive: { $ne: false } },
        { $inc: { stock: -qty, soldCount: qty } },
        { new: true }
      );
      if (!updatedProduct) {
        const exists = await Product.findById(item.productId);
        if (!exists) {
          throw Object.assign(new Error('One of the products in your cart is no longer available.'), { statusCode: 404 });
        }
        throw Object.assign(
          new Error(`Insufficient stock for "${exists.name}". Only ${exists.stock} left.`),
          { statusCode: 400 }
        );
      }
      decremented.push({ productId: updatedProduct._id, qty });
      subtotal += updatedProduct.price * qty;
      orderItems.push({
        product: updatedProduct._id,
        name: updatedProduct.name,
        image: updatedProduct.image || '',
        price: updatedProduct.price,
        qty
      });
    }

    const shippingFee = deliveryMethod === 'express'
      ? EXPRESS_SHIPPING_FEE
      : (subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE);
    const tax = Number((subtotal * TAX_RATE).toFixed(2));
    const total = Number((subtotal + shippingFee + tax).toFixed(2));

    const safePaymentMethod = ['card_test', 'upi_test', 'cod'].includes(paymentMethod) ? paymentMethod : 'card_test';
    const paymentStatus = safePaymentMethod === 'cod' ? 'pending' : 'paid';

    const order = await Order.create({
      user: req.user._id,
      items: orderItems,
      subtotal: Number(subtotal.toFixed(2)),
      shippingFee,
      discount: 0,
      tax,
      total,
      paymentMethod: safePaymentMethod,
      paymentStatus,
      transactionId: safePaymentMethod === 'cod' ? '' : (transactionId || `TXN-${Date.now()}`),
      deliveryMethod: deliveryMethod === 'express' ? 'express' : 'standard',
      notes: String(notes || '').trim(),
      shippingAddress: {
        fullName: String(shippingAddress.fullName || req.user.name || '').trim(),
        phone: String(shippingAddress.phone || req.user.phone || '').trim(),
        street: String(shippingAddress.street).trim(),
        city: String(shippingAddress.city).trim(),
        state: String(shippingAddress.state).trim(),
        zip: String(shippingAddress.zip).trim(),
        country: String(shippingAddress.country || 'United States').trim()
      }
    });

    sendOrderConfirmation(req.user.email, order).catch(() => {});
    res.status(201).json(order);
  } catch (err) {
    // Rollback stock decrements if anything failed
    for (const d of decremented) {
      await Product.findByIdAndUpdate(d.productId, { $inc: { stock: d.qty, soldCount: -d.qty } }).catch(() => {});
    }
    next(err);
  }
};

exports.getMyOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.user._id }).sort('-createdAt');
    res.json(orders);
  } catch (err) {
    next(err);
  }
};

exports.getAllOrders = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status && VALID_STATUSES.includes(req.query.status)) {
      filter.status = req.query.status;
    }
    const orders = await Order.find(filter)
      .populate('user', 'name email')
      .sort('-createdAt');
    res.json(orders);
  } catch (err) {
    next(err);
  }
};

exports.getOrderById = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid order ID.' });
    const order = await Order.findById(req.params.id).populate('user', 'name email phone');
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    const ownerId = order.user?._id?.toString();
    if (ownerId !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied.' });
    }
    res.json(order);
  } catch (err) {
    next(err);
  }
};

exports.updateOrderStatus = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid order ID.' });
    const { status, note } = req.body;
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: `Status must be one of: ${VALID_STATUSES.join(', ')}` });
    }
    const order = await Order.findById(req.params.id).populate('user', 'name email');
    if (!order) return res.status(404).json({ message: 'Order not found.' });

    const prevStatus = order.status;
    order.status = status;
    if (status === 'cancelled' && prevStatus !== 'cancelled') {
      // Restore stock once when transitioning to cancelled
      for (const item of order.items) {
        await Product.findByIdAndUpdate(item.product, { $inc: { stock: item.qty, soldCount: -item.qty } }).catch(() => {});
      }
      if (order.paymentStatus === 'paid') order.paymentStatus = 'refunded';
    } else if (status === 'delivered' && order.paymentMethod === 'cod') {
      order.paymentStatus = 'paid';
    }

    order.statusHistory.push({ status, note: note || `Updated to ${status}` });
    await order.save();

    if (order.user?.email) {
      sendStatusUpdate(order.user.email, order).catch(() => {});
    }
    res.json(order);
  } catch (err) {
    next(err);
  }
};

exports.cancelMyOrder = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid order ID.' });
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    if (order.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied.' });
    }
    if (!['pending', 'processing'].includes(order.status)) {
      return res.status(400).json({ message: 'Only pending or processing orders can be cancelled.' });
    }
    order.status = 'cancelled';
    if (order.paymentStatus === 'paid') order.paymentStatus = 'refunded';
    order.statusHistory.push({ status: 'cancelled', note: 'Cancelled by customer' });
    await order.save();

    for (const item of order.items) {
      await Product.findByIdAndUpdate(item.product, { $inc: { stock: item.qty, soldCount: -item.qty } }).catch(() => {});
    }
    res.json(order);
  } catch (err) {
    next(err);
  }
};
