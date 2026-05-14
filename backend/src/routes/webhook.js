const express = require('express');
const router = express.Router();
const paymentService = require('../services/payment');

router.post('/payment', async (req, res) => {
  try {
    const result = await paymentService.handleCallback(req.body);
    res.status(200).json(result);
  } catch (err) {
    console.error('Webhook error:', err);
    res.status(200).json({ status: 'error', message: err.message });
  }
});

router.get('/payment', async (req, res) => {
  const { ref_no, status, amount } = req.query;
  if (ref_no && status) {
    await paymentService.handleCallback({
      ref_no,
      status: status === 'success' ? 'PAID' : status,
      amount: Number(amount || 0),
    });
  }
  res.status(200).send('OK');
});

module.exports = router;
