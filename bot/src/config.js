const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../backend/.env') });

const config = {
  botToken: process.env.BOT_TOKEN || '8784039084:AAGAOMZ27nzlExFunWMdssnNZmA-xeZa3oc',
  botUsername: process.env.BOT_USERNAME || 'isplay_plus_bot',
  apiBaseUrl: process.env.API_BASE_URL || 'http://localhost:3000',
  webAppUrl: process.env.WEBAPP_URL || 'https://isplay.my.id',
};

module.exports = config;
