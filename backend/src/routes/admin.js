const express = require('express');
const router = express.Router();
const { authMiddleware, adminMiddleware } = require('../middleware/auth');
const { getDb } = require('../database');
const userService = require('../services/user');
const vipService = require('../services/vip');
const provider = require('../services/provider');
const cache = require('../services/cache');

router.use(authMiddleware, adminMiddleware);

router.get('/dashboard', (req, res) => {
  const db = getDb();
  const totalUsers = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  const activeVip = db.prepare(`
    SELECT COUNT(*) as count FROM vip_subscriptions WHERE status = 'active' AND expired_at > datetime('now')
  `).get().count;
  const revenue = db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE status = 'paid'").get().total;
  const pendingPayments = db.prepare("SELECT COUNT(*) as count FROM payments WHERE status = 'pending'").get().count;
  const todayViews = db.prepare("SELECT COUNT(*) as count FROM watch_history WHERE watched_at > datetime('now', '-1 day')").get().count;

  res.json({
    data: { totalUsers, activeVip, revenue, pendingPayments, todayViews },
  });
});

router.get('/users', (req, res) => {
  const { page = 1, limit = 50 } = req.query;
  const result = userService.getAllUsers(Number(page), Number(limit));
  res.json({ data: result });
});

router.get('/users/:id', (req, res) => {
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const vip = db.prepare("SELECT * FROM vip_subscriptions WHERE user_id = ? ORDER BY created_at DESC").all(user.id);
  const payments = db.prepare("SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC").all(user.id);

  res.json({ data: { user, vip, payments } });
});

router.get('/payments', (req, res) => {
  const db = getDb();
  const { page = 1, limit = 50, status } = req.query;
  const offset = (page - 1) * limit;

  let query = 'SELECT * FROM payments';
  let countQuery = 'SELECT COUNT(*) as count FROM payments';
  const params = [];

  if (status) {
    query += ' WHERE status = ?';
    countQuery += ' WHERE status = ?';
    params.push(status);
  }

  query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  const total = db.prepare(countQuery).get(...params).count;
  const payments = db.prepare(query).all(...params, limit, offset);

  res.json({ data: { payments, total, page: Number(page), totalPages: Math.ceil(total / limit) } });
});

router.get('/vip-list', (req, res) => {
  const list = vipService.getAllVipUsers();
  res.json({ data: list });
});

router.get('/vip-expiring', (req, res) => {
  const { days = 7 } = req.query;
  const list = vipService.getExpiringSoon(Number(days));
  res.json({ data: list });
});

router.post('/broadcast', (req, res) => {
  const { title, body } = req.body;
  if (!title) return res.status(400).json({ error: 'Title required' });

  const db = getDb();
  const users = db.prepare('SELECT id FROM users WHERE is_active = 1').all();

  const insert = db.prepare(`
    INSERT INTO notifications (user_id, type, title, body) VALUES (?, 'broadcast', ?, ?)
  `);

  const tx = db.transaction(() => {
    for (const user of users) {
      insert.run(user.id, title, body);
    }
  });
  tx();

  res.json({ message: `Broadcast sent to ${users.length} users` });
});

router.get('/provider-health', async (req, res) => {
  const results = await provider.checkAllHealth();
  res.json({ data: results });
});

router.post('/cache/clear', (req, res) => {
  const { provider: providerId, endpoint } = req.body;
  if (providerId) {
    cache.invalidate(providerId, endpoint);
    res.json({ message: `Cache cleared for ${providerId}${endpoint ? '/' + endpoint : ''}` });
  } else {
    cache.clearAll();
    res.json({ message: 'All cache cleared' });
  }
});

router.get('/analytics', (req, res) => {
  const db = getDb();
  const { range = '7d' } = req.query;
  let dateFilter;
  switch (range) {
    case '24h': dateFilter = '-1 day'; break;
    case '7d': dateFilter = '-7 days'; break;
    case '30d': dateFilter = '-30 days'; break;
    case 'all': dateFilter = '-9999 days'; break;
    default: dateFilter = '-7 days';
  }

  const stats = {
    totalUsers: db.prepare('SELECT COUNT(*) as count FROM users').get().count,
    newUsers: db.prepare(`SELECT COUNT(*) as count FROM users WHERE created_at > datetime('now', ?)`).get(dateFilter).count,
    totalRevenue: db.prepare("SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE status = 'paid'").get().total,
    revenueRange: db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE status = 'paid' AND paid_at > datetime('now', ?)`).get(dateFilter).total,
    activeVip: db.prepare("SELECT COUNT(*) as count FROM vip_subscriptions WHERE status = 'active' AND expired_at > datetime('now')").get().count,
    totalViews: db.prepare(`SELECT COUNT(*) as count FROM watch_history WHERE watched_at > datetime('now', ?)`).get(dateFilter).count,
    popularDramas: db.prepare(`
      SELECT drama_id, provider, COUNT(*) as views FROM watch_history
      WHERE watched_at > datetime('now', ?)
      GROUP BY drama_id, provider ORDER BY views DESC LIMIT 10
    `).all(dateFilter),
    revenueByDay: db.prepare(`
      SELECT DATE(paid_at) as date, SUM(amount) as revenue, COUNT(*) as transactions
      FROM payments WHERE status = 'paid' AND paid_at > datetime('now', ?)
      GROUP BY DATE(paid_at) ORDER BY date
    `).all(dateFilter),
    userGrowth: db.prepare(`
      SELECT DATE(created_at) as date, COUNT(*) as count
      FROM users WHERE created_at > datetime('now', ?)
      GROUP BY DATE(created_at) ORDER BY date
    `).all(dateFilter),
  };

  res.json({ data: stats });
});

router.get('/logs', (req, res) => {
  const db = getDb();
  const { page = 1, limit = 100 } = req.query;
  const offset = (page - 1) * limit;
  const logs = db.prepare(`
    SELECT al.*, u.username as admin_name
    FROM admin_logs al LEFT JOIN users u ON al.admin_id = u.id
    ORDER BY al.created_at DESC LIMIT ? OFFSET ?
  `).all(limit, offset);
  const total = db.prepare('SELECT COUNT(*) as count FROM admin_logs').get().count;
  res.json({ data: { logs, total, page: Number(page), totalPages: Math.ceil(total / limit) } });
});

router.get('/error-logs', (req, res) => {
  const db = getDb();
  const logs = db.prepare(`
    SELECT * FROM provider_health_logs WHERE is_healthy = 0 ORDER BY checked_at DESC LIMIT 100
  `).all();
  res.json({ data: logs });
});

module.exports = router;
