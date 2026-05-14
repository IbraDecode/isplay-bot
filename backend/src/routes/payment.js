const express = require('express');
const router = express.Router();
const paymentService = require('../services/payment');
const { authMiddleware } = require('../middleware/auth');
const { paymentLimiter } = require('../middleware/rateLimit');

router.post('/create', authMiddleware, paymentLimiter, async (req, res) => {
  const { packageType, method = 'qris' } = req.body;
  if (!packageType) return res.status(400).json({ error: 'Package type required' });

  try {
    const invoice = await paymentService.createInvoice(req.user.id, packageType, method);
    res.json({ data: invoice });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/history', authMiddleware, (req, res) => {
  const history = paymentService.getPaymentHistory(req.user.id);
  res.json({ data: history });
});

router.get('/:refNo', authMiddleware, async (req, res) => {
  const payment = paymentService.getPaymentByRef(req.params.refNo);
  if (!payment) return res.status(404).json({ error: 'Payment not found' });
  if (payment.user_id !== req.user.id && !req.user.isAdmin) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const status = await paymentService.checkOrder(req.params.refNo);
  res.json({ data: { ...payment, currentStatus: status } });
});

module.exports = router;
