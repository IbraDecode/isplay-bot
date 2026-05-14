const express = require('express');
const router = express.Router();
const { getDb } = require('../database');
const userService = require('../services/user');
const vipService = require('../services/vip');
const { authMiddleware } = require('../middleware/auth');

router.post('/redeem', authMiddleware, (req, res) => {
  const { code } = req.body;
  if (!code) return res.status(400).json({ error: 'Code required' });

  const db = getDb();
  const redeem = db.prepare('SELECT * FROM redeem_codes WHERE code = ? AND is_active = 1').get(code);
  if (!redeem) return res.status(404).json({ error: 'Invalid code' });

  if (redeem.expires_at && new Date(redeem.expires_at) < new Date()) {
    return res.status(400).json({ error: 'Code expired' });
  }

  if (redeem.used_count >= redeem.max_uses) {
    return res.status(400).json({ error: 'Code already used' });
  }

  const vipId = vipService.activateVip(req.user.id, 'custom', redeem.value, 'redeem', `Redeem code: ${code}`);

  db.prepare('UPDATE redeem_codes SET used_count = used_count + 1 WHERE id = ?').run(redeem.id);

  res.json({ data: { vipId, daysAdded: redeem.value }, message: 'VIP activated via redeem code' });
});

router.get('/referral', authMiddleware, (req, res) => {
  const stats = userService.getReferralStats(req.user.id);
  res.json({ data: stats });
});

router.get('/referral/leaderboard', authMiddleware, (req, res) => {
  const db = getDb();
  const leaderboard = db.prepare(`
    SELECT u.username, u.first_name, COUNT(r.id) as referrals
    FROM referrals r JOIN users u ON r.referrer_id = u.id
    GROUP BY r.referrer_id ORDER BY referrals DESC LIMIT 10
  `).all();
  res.json({ data: leaderboard });
});

module.exports = router;
