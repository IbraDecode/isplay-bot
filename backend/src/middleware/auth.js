const userService = require('../services/user');

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized', message: 'Token required' });
  }

  const token = authHeader.split(' ')[1];
  const decoded = userService.verifyToken(token);
  if (!decoded) {
    return res.status(401).json({ error: 'Unauthorized', message: 'Invalid or expired token' });
  }

  req.user = decoded;
  next();
}

function adminMiddleware(req, res, next) {
  if (!req.user || !req.user.isAdmin) {
    return res.status(403).json({ error: 'Forbidden', message: 'Admin access required' });
  }
  next();
}

async function telegramAuthMiddleware(req, res, next) {
  const { initData } = req.body || req.query;
  if (!initData && req.method === 'GET' && req.query.hash) {
    return next();
  }

  if (!initData) {
    return res.status(401).json({ error: 'Unauthorized', message: 'Telegram initData required' });
  }

  try {
    const crypto = require('crypto');
    const botToken = require('../config').bot.token;
    const parsed = new URLSearchParams(initData);
    const hash = parsed.get('hash');
    parsed.delete('hash');

    const sorted = [];
    parsed.sort();
    for (const [key, value] of parsed) {
      sorted.push(`${key}=${value}`);
    }

    const dataCheckString = sorted.join('\n');
    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
    const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

    if (computedHash !== hash) {
      return res.status(401).json({ error: 'Unauthorized', message: 'Invalid initData' });
    }

    const user = JSON.parse(parsed.get('user') || '{}');
    req.telegramUser = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Unauthorized', message: 'Invalid initData format' });
  }
}

function premiumMiddleware(req, res, next) {
  const userId = req.user?.id || req.query.userId || req.body?.userId;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const vipService = require('../services/vip');
  if (!vipService.isVipActive(userId)) {
    return res.status(403).json({
      error: 'Premium Required',
      message: 'VIP subscription required to access this content',
      code: 'VIP_REQUIRED',
    });
  }
  next();
}

module.exports = { authMiddleware, adminMiddleware, telegramAuthMiddleware, premiumMiddleware };
