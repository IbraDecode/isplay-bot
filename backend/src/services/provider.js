const axios = require('axios');
const config = require('../config');
const cache = require('./cache');
const { getDb } = require('../database');

class ProviderEngine {
  constructor(providers) {
    this.providers = providers;
    this.http = axios.create({
      timeout: 15000,
      headers: { 'User-Agent': 'ISPLAY/1.0' },
    });
  }

  _getAuthParams(provider) {
    const auth = provider.auth;
    if (auth.type === 'query' && auth.key === 'code') {
      return { [auth.key]: config.nanoApiToken };
    }
    return {};
  }

  _needsAuth(provider, endpointName) {
    if (provider.allEndpointsAuth) return true;
    return (provider.authEndpoints || []).includes(endpointName);
  }

  async _request(provider, endpointPath, params = {}) {
    const authParams = this._getAuthParams(provider);
    const allParams = { ...params, ...authParams };

    let fullUrl = provider.baseUrl + endpointPath;
    Object.keys(allParams).forEach(k => {
      if (fullUrl.includes(`:${k}`)) {
        fullUrl = fullUrl.replace(`:${k}`, encodeURIComponent(allParams[k]));
        delete allParams[k];
      }
    });

    try {
      const response = await this.http.get(fullUrl, {
        params: allParams,
        responseType: 'json',
      });
      return response.data;
    } catch (error) {
      const errMsg = error.response?.data ? JSON.stringify(error.response.data) : error.message;
      throw new Error(`[${provider.id}] ${errMsg}`);
    }
  }

  async fetch(providerId, endpointName, params = {}) {
    const provider = this.providers.find(p => p.id === providerId);
    if (!provider) throw new Error(`Provider ${providerId} not found`);

    const endpointPath = provider.endpoints[endpointName];
    if (!endpointPath) throw new Error(`Endpoint ${endpointName} not found for ${providerId}`);

    const cacheKey = `${endpointName}:${JSON.stringify(params)}`;
    const cached = await cache.get(providerId, cacheKey);
    if (cached) return cached;

    const data = await this._request(provider, endpointPath, params);
    cache.set(providerId, cacheKey, data);
    return data;
  }

  async fetchWithFallback(endpointName, params = {}, preferredProvider = null) {
    const sorted = [...this.providers].sort((a, b) => {
      if (a.id === preferredProvider) return -1;
      if (b.id === preferredProvider) return 1;
      return a.priority - b.priority;
    });

    const errors = [];
    for (const provider of sorted) {
      const ep = provider.endpoints[endpointName];
      if (!ep) continue;

      try {
        return await this.fetch(provider.id, endpointName, params);
      } catch (err) {
        errors.push({ provider: provider.id, error: err.message });
        continue;
      }
    }

    throw new Error(`All providers failed: ${JSON.stringify(errors)}`);
  }

  async checkHealth(providerId) {
    const provider = this.providers.find(p => p.id === providerId);
    if (!provider) return { healthy: false, error: 'Unknown provider' };

    const start = Date.now();
    try {
      await this._request(provider, provider.healthCheckEndpoint);
      const responseTime = Date.now() - start;

      try {
        const db = getDb();
        db.prepare(`
          INSERT INTO provider_health_logs (provider, endpoint, status_code, response_time, is_healthy, checked_at)
          VALUES (?, ?, 200, ?, 1, datetime('now'))
        `).run(providerId, provider.healthCheckEndpoint, responseTime);
      } catch (e) { /* silent */ }

      return { healthy: true, responseTime };
    } catch (err) {
      try {
        const db = getDb();
        db.prepare(`
          INSERT INTO provider_health_logs (provider, endpoint, status_code, response_time, is_healthy, error_message, checked_at)
          VALUES (?, ?, 0, 0, 0, ?, datetime('now'))
        `).run(providerId, provider.healthCheckEndpoint, err.message);
      } catch (e) { /* silent */ }

      return { healthy: false, error: err.message };
    }
  }

  async checkAllHealth() {
    const results = await Promise.allSettled(
      this.providers.map(p => this.checkHealth(p.id))
    );
    return this.providers.map((p, i) => ({
      id: p.id,
      name: p.name,
      healthy: results[i].status === 'fulfilled' ? results[i].value.healthy : false,
      responseTime: results[i].status === 'fulfilled' ? (results[i].value.responseTime || 0) : 0,
      error: results[i].status === 'fulfilled' ? results[i].value.error : results[i].reason?.message,
    }));
  }

  getActiveProviders() {
    return this.providers.filter(p => p.priority > 0);
  }

  getProviderById(id) {
    return this.providers.find(p => p.id === id);
  }

  getProviderList() {
    return this.providers.map(({ id, name, priority }) => ({ id, name, priority }));
  }
}

const providerEngine = new ProviderEngine(require('../config/providers'));

module.exports = providerEngine;
