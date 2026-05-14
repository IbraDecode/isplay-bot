const express = require('express');
const router = express.Router();
const vipService = require('../services/vip');
const { authMiddleware } = require('../middleware/auth');

router.get('/packages', (req, res) => {
  res.json({ data: vipService.getPackages() });
});

router.get('/status', authMiddleware, (req, res) => {
  const vip = vipService.getUserVip(req.user.id);
  if (!vip) {
    return res.json({ data: { active: false, expiredAt: null } });
  }
  res.json({
    data: {
      active: true,
      packageType: vip.package_type,
      startedAt: vip.started_at,
      expiredAt: vip.expired_at,
      daysLeft: Math.max(0, Math.ceil((new Date(vip.expired_at) - new Date()) / 86400000)),
    },
  });
});

router.post('/grant', authMiddleware, async (req, res) => {
  if (!req.user.isAdmin) {
    return res.status(403).json({ error: 'Admin only' });
  }

  const { userId, packageType, days, notes } = req.body;
  try {
    let result;
    if (days) {
      result = vipService.addDays(userId, days, notes);
    } else {
      result = vipService.grantVip(userId, packageType, 'admin', notes);
    }
    res.json({ data: { vipId: result }, message: 'VIP granted successfully' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/revoke', authMiddleware, async (req, res) => {
  if (!req.user.isAdmin) {
    return res.status(403).json({ error: 'Admin only' });
  }
  const { userId } = req.body;
  vipService.deactivateVip(userId);
  res.json({ message: 'VIP revoked' });
});

router.get('/analytics', authMiddleware, async (req, res) => {
  if (!req.user.isAdmin) {
    return res.status(403).json({ error: 'Admin only' });
  }
  const analytics = vipService.getVipAnalytics();
  res.json({ data: analytics });
});

module.exports = router;
