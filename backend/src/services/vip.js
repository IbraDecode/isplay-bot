const { getDb } = require('../database');

const VIP_PACKAGES = {
  monthly:    { days: 30,  price: 25000,  label: '1 Bulan' },
  quarterly:  { days: 90,  price: 65000,  label: '3 Bulan' },
  semiannual: { days: 180, price: 120000, label: '6 Bulan' },
  yearly:     { days: 365, price: 200000, label: '1 Tahun' },
};

class VipService {
  getUserVip(userId) {
    const db = getDb();
    return db.prepare(`
      SELECT * FROM vip_subscriptions
      WHERE user_id = ? AND status = 'active' AND expired_at > datetime('now')
      ORDER BY expired_at DESC LIMIT 1
    `).get(userId);
  }

  isVipActive(userId) {
    const vip = this.getUserVip(userId);
    return !!vip;
  }

  getVipExpiry(userId) {
    const vip = this.getUserVip(userId);
    return vip ? vip.expired_at : null;
  }

  activateVip(userId, packageType, durationDays, grantedBy = 'payment', notes = null) {
    const db = getDb();
    const pkg = VIP_PACKAGES[packageType];
    const price = pkg ? pkg.price : 0;

    const existing = this.getUserVip(userId);
    let startDate, endDate;

    if (existing && grantedBy === 'payment') {
      startDate = existing.expired_at;
    } else {
      startDate = new Date().toISOString();
    }

    endDate = new Date(new Date(startDate).getTime() + durationDays * 86400000).toISOString();

    if (existing && grantedBy === 'payment') {
      db.prepare(`
        UPDATE vip_subscriptions
        SET expired_at = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(endDate, existing.id);
      return existing.id;
    }

    const result = db.prepare(`
      INSERT INTO vip_subscriptions (user_id, package_type, duration_days, price, started_at, expired_at, status, granted_by, notes)
      VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)
    `).run(userId, packageType, durationDays, price, startDate, endDate, grantedBy, notes);

    return result.lastInsertRowid;
  }

  deactivateVip(userId) {
    const db = getDb();
    db.prepare(`
      UPDATE vip_subscriptions SET status = 'expired', updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ? AND status = 'active'
    `).run(userId);
  }

  grantVip(userId, packageType, grantedBy = 'admin', notes = null) {
    const pkg = VIP_PACKAGES[packageType];
    if (!pkg) throw new Error('Invalid package type');

    return this.activateVip(userId, packageType, pkg.days, grantedBy, notes);
  }

  addDays(userId, days, notes = null) {
    return this.activateVip(userId, 'custom', days, 'admin', notes);
  }

  getAllVipUsers() {
    const db = getDb();
    return db.prepare(`
      SELECT u.*, vs.package_type, vs.expired_at, vs.started_at
      FROM users u
      JOIN vip_subscriptions vs ON u.id = vs.user_id
      WHERE vs.status = 'active' AND vs.expired_at > datetime('now')
      ORDER BY vs.expired_at ASC
    `).all();
  }

  getExpiringSoon(days = 7) {
    const db = getDb();
    return db.prepare(`
      SELECT u.*, vs.package_type, vs.expired_at
      FROM users u
      JOIN vip_subscriptions vs ON u.id = vs.user_id
      WHERE vs.status = 'active'
        AND vs.expired_at > datetime('now')
        AND vs.expired_at < datetime('now', '+' || ? || ' days')
      ORDER BY vs.expired_at ASC
    `).all(days);
  }

  getExpiredVip() {
    const db = getDb();
    return db.prepare(`
      SELECT u.*, vs.package_type, vs.expired_at
      FROM users u
      JOIN vip_subscriptions vs ON u.id = vs.user_id
      WHERE vs.status = 'active' AND vs.expired_at < datetime('now')
    `).all();
  }

  bulkExpireCheck() {
    const db = getDb();
    const expired = this.getExpiredVip();
    db.prepare(`
      UPDATE vip_subscriptions SET status = 'expired', updated_at = CURRENT_TIMESTAMP
      WHERE status = 'active' AND expired_at < datetime('now')
    `).run();
    return expired;
  }

  getVipAnalytics() {
    const db = getDb();
    return {
      activeCount: db.prepare(`
        SELECT COUNT(*) as count FROM vip_subscriptions
        WHERE status = 'active' AND expired_at > datetime('now')
      `).get().count,
      expiringThisWeek: this.getExpiringSoon(7).length,
      totalRevenue: db.prepare(`
        SELECT COALESCE(SUM(price), 0) as total FROM payments WHERE status = 'paid'
      `).get().total,
      byPackage: db.prepare(`
        SELECT package_type, COUNT(*) as count FROM vip_subscriptions
        WHERE status = 'active' AND expired_at > datetime('now')
        GROUP BY package_type
      `).all(),
    };
  }

  getPackages() {
    return Object.entries(VIP_PACKAGES).map(([key, val]) => ({
      id: key,
      ...val,
    }));
  }
}

module.exports = new VipService();
