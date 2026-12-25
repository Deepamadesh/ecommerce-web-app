const router = require('express').Router();
const Newsletter = require('../models/Newsletter');

router.post('/', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ message: 'Please enter a valid email address.' });
    }
    const existing = await Newsletter.findOne({ email });
    if (existing) {
      return res.status(200).json({ message: 'You are already subscribed to ShopEase updates!' });
    }
    await Newsletter.create({ email });
    res.status(201).json({ message: 'Subscribed! Welcome to the ShopEase newsletter.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
