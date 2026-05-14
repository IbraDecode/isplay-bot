require('dotenv').config();

module.exports = {
  port: parseInt(process.env.PORT || '3000'),
  nodeEnv: process.env.NODE_ENV || 'production',
  databasePath: process.env.DATABASE_PATH || './data/isplay.db',
  bot: {
    token: process.env.BOT_TOKEN,
    username: process.env.BOT_USERNAME,
  },
  nanoApiToken: process.env.NANO_API_TOKEN,
  mustika: {
    apiKey: process.env.MUSTIKA_API_KEY,
    baseUrl: process.env.MUSTIKA_BASE_URL || 'https://mustikapayment.com',
    webhookUrl: process.env.MUSTIKA_WEBHOOK_URL,
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'isplay-secret',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  adminIds: (process.env.ADMIN_IDS || '').split(',').map(Number).filter(Boolean),
  cache: {
    ttl: parseInt(process.env.CACHE_TTL || '7200'),
    checkPeriod: parseInt(process.env.CACHE_CHECK_PERIOD || '600'),
  },
  rateLimit: {
    window: parseInt(process.env.RATE_LIMIT_WINDOW || '60000'),
    max: parseInt(process.env.RATE_LIMIT_MAX || '100'),
  },
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  logLevel: process.env.LOG_LEVEL || 'info',
};
