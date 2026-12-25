const router = require('express').Router();
const { protect } = require('../middleware/auth');

// Test-mode payment intent simulation — NEVER accepts or stores raw card numbers/CVVs.
router.post('/process', protect, async (req, res) => {
  const { method = 'card_test', amount, simulateOutcome = 'success' } = req.body;
  const numAmount = Number(amount);

  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    return res.status(400).json({ message: 'Valid payment amount is required.' });
  }
  if (!['card_test', 'upi_test', 'cod'].includes(method)) {
    return res.status(400).json({ message: 'Unsupported payment method.' });
  }

  await new Promise(r => setTimeout(r, 400));

  if (method !== 'cod' && simulateOutcome === 'decline') {
    return res.status(402).json({ message: 'Test payment declined. Please try again or choose Cash on Delivery.' });
  }

  res.json({
    success: true,
    mode: 'test',
    method,
    transactionId: method === 'cod' ? '' : `TXN-TEST-${Date.now()}`,
    amount: Number(numAmount.toFixed(2)),
    message: method === 'cod' ? 'Cash on Delivery selected' : 'Test payment authorized successfully'
  });
});

module.exports = router;
