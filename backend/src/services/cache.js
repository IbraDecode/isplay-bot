const NodeCache = require('node-cache');
const config = require('../config');
const { getDb } = require('../database');

class CacheService {
  constructor() {
    this.memoryCache = new NodeCache({
      stdTTL: config.cache.ttl,
      checkperiod: config.cache.checkPeriod,
    });
  }

  _dbCacheKey(provider, endpoint, params) {
    return `${provider}:${endpoint}:${JSON.stringify(params || {})}`;
  }

  async get(provider, endpoint, params = {}) {
    const key = this._dbCacheKey(provider, endpoint, params);

    const memResult = this.memoryCache.get(key);
    if (memResult) return memResult;

    try {
      const db = getDb();
      const row = db.prepare(
        'SELECT response, expires_at FROM provider_cache WHERE provider = ? AND endpoint = ? AND params = ? AND expires_at > datetime("now")'
      ).get(provider, endpoint, JSON.stringify(params));

      if (row) {
        const data = JSON.parse(row.response);
        this.memoryCache.set(key, data);
        return data;
      }
    } catch (e) {
      // silent - return null if db fails
    }
    return null;
  }

  set(provider, endpoint, params = {}, data, customTtl = null) {
    const key = this._dbCacheKey(provider, endpoint, params);
    const ttl = customTtl || config.cache.ttl;

    this.memoryCache.set(key, data, ttl);

    try {
      const db = getDb();
      db.prepare(`
        INSERT INTO provider_cache (provider, endpoint, params, response, expires_at)
        VALUES (?, ?, ?, ?, datetime('now', '+' || ? || ' seconds'))
        ON CONFLICT(provider, endpoint, params)
        DO UPDATE SET response = excluded.response, expires_at = excluded.expires_at, cached_at = CURRENT_TIMESTAMP
      `).run(provider, endpoint, JSON.stringify(params), JSON.stringify(data), ttl);
    } catch (e) {
      // silent
    }
  }

  invalidate(provider, endpoint = null) {
    const pattern = endpoint ? `${provider}:${endpoint}:` : `${provider}:`;
    const keys = this.memoryCache.keys().filter(k => k.startsWith(pattern));
    keys.forEach(k => this.memoryCache.del(k));

    try {
      const db = getDb();
      if (endpoint) {
        db.prepare('DELETE FROM provider_cache WHERE provider = ? AND endpoint = ?').run(provider, endpoint);
      } else {
        db.prepare('DELETE FROM provider_cache WHERE provider = ?').run(provider);
      }
    } catch (e) {
      // silent
    }
  }

  async getOrFetch(provider, endpoint, params = {}, fetchFn, ttl = null) {
    const cached = await this.get(provider, endpoint, params);
    if (cached) return cached;

    const data = await fetchFn();
    this.set(provider, endpoint, params, data, ttl);
    return data;
  }

  cleanup() {
    try {
      const db = getDb();
      db.prepare('DELETE FROM provider_cache WHERE expires_at < datetime("now")').run();
      db.prepare('DELETE FROM stream_cache WHERE expires_at < datetime("now")').run();
    } catch (e) {
      // silent
    }
  }

  clearAll() {
    this.memoryCache.flushAll();
    try {
      const db = getDb();
      db.prepare('DELETE FROM provider_cache').run();
    } catch (e) {
      // silent
    }
  }
}

module.exports = new CacheService();
