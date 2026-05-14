const express = require('express');
const router = express.Router();
const provider = require('../services/provider');
const cache = require('../services/cache');
const { apiLimiter } = require('../middleware/rateLimit');

router.use(apiLimiter);

router.get('/providers', (req, res) => {
  res.json({ data: provider.getProviderList() });
});

router.get('/providers/:id/health', async (req, res) => {
  const result = await provider.checkHealth(req.params.id);
  res.json(result);
});

router.get('/providers/health', async (req, res) => {
  const results = await provider.checkAllHealth();
  res.json({ data: results });
});

router.get('/search', async (req, res) => {
  const { q, provider: pref, lang = 'id', page = 1 } = req.query;
  if (!q) return res.status(400).json({ error: 'Search query required' });

  try {
    const result = await provider.fetchWithFallback('search', { q, lang, page }, pref);
    res.json({ data: result, provider: pref || 'auto' });
  } catch (err) {
    res.status(502).json({ error: 'Search failed', message: err.message });
  }
});

router.get('/home', async (req, res) => {
  const { provider: pref, lang = 'id', page = 1 } = req.query;

  try {
    const homeEndpoints = ['home', 'homepage', 'foryou', 'hot', 'popular'];
    const result = await provider.fetchWithFallback('home', { lang, page }, pref);
    res.json({ data: result, provider: pref || 'auto' });
  } catch (err) {
    res.status(502).json({ error: 'Failed to fetch home', message: err.message });
  }
});

router.get('/trending', async (req, res) => {
  const { provider: pref, lang = 'id' } = req.query;
  try {
    const result = await provider.fetchWithFallback('trending', { lang }, pref);
    res.json({ data: result, provider: pref || 'auto' });
  } catch (err) {
    try {
      const result = await provider.fetchWithFallback('hot', { lang }, pref);
      return res.json({ data: result, provider: pref || 'auto' });
    } catch (err2) {
      res.status(502).json({ error: 'Failed', message: err.message });
    }
  }
});

router.get('/latest', async (req, res) => {
  const { provider: pref, lang = 'id', page = 1 } = req.query;
  try {
    const result = await provider.fetchWithFallback('latest', { lang, page }, pref);
    res.json({ data: result });
  } catch {
    try {
      const result = await provider.fetchWithFallback('new', { lang, page }, pref);
      return res.json({ data: result });
    } catch (err) {
      res.status(502).json({ error: 'Failed', message: err.message });
    }
  }
});

router.get('/popular', async (req, res) => {
  const { provider: pref, lang = 'id', page = 1 } = req.query;
  try {
    const result = await provider.fetchWithFallback('popular', { lang, page }, pref);
    res.json({ data: result });
  } catch (err) {
    res.status(502).json({ error: 'Failed', message: err.message });
  }
});

router.get('/recommended', async (req, res) => {
  const { provider: pref, lang = 'id' } = req.query;
  try {
    const result = await provider.fetchWithFallback('recommended', { lang }, pref);
    res.json({ data: result });
  } catch {
    try {
      const result = await provider.fetchWithFallback('recommend', { lang }, pref);
      return res.json({ data: result });
    } catch (err) {
      res.status(502).json({ error: 'Failed', message: err.message });
    }
  }
});

router.get('/drama/:id', async (req, res) => {
  const { id } = req.params;
  const { provider: pref, lang = 'id' } = req.query;

  try {
    const detailEndpoints = ['show', 'drama', 'detail', 'book'];
    for (const ep of detailEndpoints) {
      try {
        const result = await provider.fetch(pref || 'dramabox', ep, { id, lang });
        return res.json({ data: result, provider: pref || 'dramabox' });
      } catch {}
    }
    const result = await provider.fetchWithFallback('drama', { id, lang }, pref);
    res.json({ data: result });
  } catch (err) {
    res.status(502).json({ error: 'Failed', message: err.message });
  }
});

router.get('/drama/:id/episodes', async (req, res) => {
  const { id } = req.params;
  const { provider: pref, lang = 'id' } = req.query;

  try {
    const epEndpoints = ['episodes', 'episode', 'chapters', 'alleps', 'allepisodes'];
    for (const ep of epEndpoints) {
      try {
        const result = await provider.fetch(pref || 'dramabox', ep, { id, lang });
        return res.json({ data: result, provider: pref || 'dramabox' });
      } catch {}
    }
    const result = await provider.fetchWithFallback('episodes', { id, lang }, pref);
    res.json({ data: result });
  } catch (err) {
    res.status(502).json({ error: 'Failed', message: err.message });
  }
});

router.get('/watch/:id/:ep', async (req, res) => {
  const { id, ep } = req.params;
  const { provider: pref, lang = 'id' } = req.query;

  try {
    const watchEndpoints = ['watch', 'play', 'stream', 'unlock'];
    for (const epName of watchEndpoints) {
      try {
        const result = await provider.fetch(pref || 'dramabox', epName, { id, ep, lang, dramaId: id, episodeNo: ep, cid: id, vid: ep, chapterId: ep });
        return res.json({ data: result, provider: pref || 'dramabox' });
      } catch {}
    }
    const result = await provider.fetchWithFallback('play', { id, ep, lang }, pref);
    res.json({ data: result });
  } catch (err) {
    res.status(502).json({ error: 'Failed', message: err.message });
  }
});

router.get('/categories', async (req, res) => {
  const { provider: pref, lang = 'id' } = req.query;
  try {
    const result = await provider.fetchWithFallback('categories', { lang }, pref);
    res.json({ data: result });
  } catch (err) {
    res.status(502).json({ error: 'Failed', message: err.message });
  }
});

router.get('/languages', async (req, res) => {
  const { provider: pref } = req.query;
  try {
    const result = await provider.fetchWithFallback('languages', {}, pref);
    res.json({ data: result });
  } catch (err) {
    res.status(502).json({ error: 'Failed', message: err.message });
  }
});

router.get('/:provider/:endpoint', async (req, res) => {
  const { provider: p, endpoint } = req.params;
  try {
    const result = await provider.fetch(p, endpoint, req.query);
    res.json({ data: result });
  } catch (err) {
    res.status(502).json({ error: 'Failed', message: err.message });
  }
});

module.exports = router;
