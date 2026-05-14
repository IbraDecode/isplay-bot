const express = require('express');
const router = express.Router();
const userService = require('../services/user');
const { telegramAuthMiddleware, authMiddleware } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');

router.post('/telegram', authLimiter, telegramAuthMiddleware, async (req, res) => {
  try {
    const tgUser = req.telegramUser;
    const user = userService.findOrCreate(tgUser.id, {
      username: tgUser.username,
      first_name: tgUser.first_name,
      last_name: tgUser.last_name,
      language_code: tgUser.language_code,
      start_param: req.body.start_param || req.query.start_param,
    });

    const token = userService.generateToken(user);
    const vipService = require('../services/vip');
    const vip = vipService.getUserVip(user.id);

    res.json({
      data: {
        user: {
          id: user.id,
          telegramId: user.telegram_id,
          username: user.username,
          firstName: user.first_name,
          referralCode: user.referral_code,
        },
        token,
        vip: vip ? {
          packageType: vip.package_type,
          expiredAt: vip.expired_at,
          status: vip.status,
        } : null,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Auth failed', message: err.message });
  }
});

router.get('/verify', authMiddleware, async (req, res) => {
  const user = userService.getUser(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const vipService = require('../services/vip');
  const vip = vipService.getUserVip(user.id);

  res.json({
    data: {
      user: {
        id: user.id,
        telegramId: user.telegram_id,
        username: user.username,
        firstName: user.first_name,
        isAdmin: user.is_admin,
        referralCode: user.referral_code,
      },
      vip: vip ? {
        packageType: vip.package_type,
        expiredAt: vip.expired_at,
        status: vip.status,
      } : null,
    },
  });
});

module.exports = router;
