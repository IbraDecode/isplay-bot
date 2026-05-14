const express = require('express');
const router = express.Router();
const userService = require('../services/user');
const { authMiddleware } = require('../middleware/auth');
const { getDb } = require('../database');

router.use(authMiddleware);

router.get('/profile', (req, res) => {
  const user = userService.getUser(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const vipService = require('../services/vip');
  const vip = vipService.getUserVip(user.id);
  const refStats = userService.getReferralStats(user.id);

  res.json({
    data: {
      id: user.id,
      telegramId: user.telegram_id,
      username: user.username,
      firstName: user.first_name,
      languageCode: user.language_code,
      isAdmin: user.is_admin,
      referralCode: user.referral_code,
      referralStats: refStats,
      vip: vip ? {
        packageType: vip.package_type,
        expiredAt: vip.expired_at,
      } : null,
      createdAt: user.created_at,
    },
  });
});

router.get('/bookmarks', (req, res) => {
  const db = getDb();
  const bookmarks = db.prepare(
    'SELECT * FROM bookmarks WHERE user_id = ? ORDER BY created_at DESC'
  ).all(req.user.id);
  res.json({ data: bookmarks });
});

router.post('/bookmarks', (req, res) => {
  const { provider, dramaId, dramaData } = req.body;
  const db = getDb();
  db.prepare(`
    INSERT OR REPLACE INTO bookmarks (user_id, provider, drama_id, drama_data)
    VALUES (?, ?, ?, ?)
  `).run(req.user.id, provider, dramaId, JSON.stringify(dramaData));
  res.json({ message: 'Bookmarked' });
});

router.delete('/bookmarks/:provider/:dramaId', (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM bookmarks WHERE user_id = ? AND provider = ? AND drama_id = ?')
    .run(req.user.id, req.params.provider, req.params.dramaId);
  res.json({ message: 'Removed' });
});

router.get('/continue-watching', (req, res) => {
  const db = getDb();
  const list = db.prepare(`
    SELECT * FROM continue_watching WHERE user_id = ? ORDER BY updated_at DESC LIMIT 20
  `).all(req.user.id);
  res.json({ data: list });
});

router.post('/continue-watching', (req, res) => {
  const { provider, dramaId, episodeId, position, duration, dramaData } = req.body;
  const db = getDb();
  db.prepare(`
    INSERT INTO continue_watching (user_id, provider, drama_id, episode_id, position, duration, drama_data, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id, provider, drama_id, episode_id)
    DO UPDATE SET position = excluded.position, duration = excluded.duration, drama_data = excluded.drama_data, updated_at = CURRENT_TIMESTAMP
  `).run(req.user.id, provider, dramaId, episodeId, position || 0, duration || 0, JSON.stringify(dramaData || {}));
  res.json({ message: 'Updated' });
});

router.get('/watch-history', (req, res) => {
  const db = getDb();
  const { page = 1, limit = 50 } = req.query;
  const offset = (page - 1) * limit;
  const history = db.prepare(`
    SELECT * FROM watch_history WHERE user_id = ? ORDER BY watched_at DESC LIMIT ? OFFSET ?
  `).all(req.user.id, limit, offset);
  res.json({ data: history, page, limit });
});

router.post('/watch-history', (req, res) => {
  const { provider, dramaId, episodeId, watchedDuration, totalDuration, completed } = req.body;
  const db = getDb();
  db.prepare(`
    INSERT INTO watch_history (user_id, provider, drama_id, episode_id, watched_duration, total_duration, completed)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(req.user.id, provider, dramaId, episodeId, watchedDuration || 0, totalDuration || 0, completed ? 1 : 0);
  res.json({ message: 'Recorded' });
});

router.get('/notifications', (req, res) => {
  const db = getDb();
  const notifs = db.prepare(`
    SELECT * FROM notifications WHERE user_id = ? OR user_id IS NULL ORDER BY sent_at DESC LIMIT 50
  `).all(req.user.id);
  res.json({ data: notifs });
});

router.post('/notifications/read', (req, res) => {
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user.id);
  res.json({ message: 'Marked as read' });
});

module.exports = router;
