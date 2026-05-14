const { getDb } = require('../database');
const config = require('../config');
const jwt = require('jsonwebtoken');

class UserService {
  findOrCreate(telegramId, userData = {}) {
    const db = getDb();
    let user = db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(telegramId);

    if (!user) {
      const referralCode = this._generateReferralCode(telegramId);
      const result = db.prepare(`
        INSERT INTO users (telegram_id, username, first_name, last_name, language_code, referral_code)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        telegramId,
        userData.username || null,
        userData.first_name || null,
        userData.last_name || null,
        userData.language_code || 'id',
        referralCode
      );
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);

      if (userData.start_param) {
        this._processReferral(user.id, userData.start_param);
      }
    } else {
      db.prepare(`
        UPDATE users SET username = COALESCE(?, username), first_name = COALESCE(?, first_name),
        last_name = COALESCE(?, last_name), updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(userData.username, userData.first_name, userData.last_name, user.id);
    }

    return user;
  }

  _generateReferralCode(telegramId) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code + telegramId.toString().slice(-4);
  }

  _processReferral(newUserId, startParam) {
    if (!startParam || !startParam.startsWith('ref_')) return;
    const refCode = startParam.replace('ref_', '');

    const db = getDb();
    const referrer = db.prepare('SELECT * FROM users WHERE referral_code = ?').get(refCode);
    if (!referrer || referrer.id === newUserId) return;

    db.prepare(`
      UPDATE users SET referred_by = ? WHERE id = ?
    `).run(referrer.id, newUserId);

    db.prepare(`
      INSERT OR IGNORE INTO referrals (referrer_id, referred_id) VALUES (?, ?)
    `).run(referrer.id, newUserId);
  }

  getUser(id) {
    const db = getDb();
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  }

  getUserByTelegram(telegramId) {
    const db = getDb();
    return db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(telegramId);
  }

  getAllUsers(page = 1, limit = 50) {
    const db = getDb();
    const offset = (page - 1) * limit;
    const users = db.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT ? OFFSET ?').all(limit, offset);
    const total = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
    return { users, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  isAdmin(telegramId) {
    return config.adminIds.includes(Number(telegramId));
  }

  generateToken(user) {
    return jwt.sign(
      { id: user.id, telegramId: user.telegram_id, isAdmin: user.is_admin },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn }
    );
  }

  verifyToken(token) {
    try {
      return jwt.verify(token, config.jwt.secret);
    } catch {
      return null;
    }
  }

  getReferralStats(userId) {
    const db = getDb();
    const total = db.prepare('SELECT COUNT(*) as count FROM referrals WHERE referrer_id = ?').get(userId).count;
    const reward = db.prepare('SELECT COALESCE(SUM(reward_amount), 0) as total FROM referrals WHERE referrer_id = ?').get(userId).total;
    return { total, reward };
  }
}

module.exports = new UserService();
