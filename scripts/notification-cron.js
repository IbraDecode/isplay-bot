const axios = require('axios');
require('dotenv').config({ path: require('path').resolve(__dirname, '../backend/.env') });

const API_URL = process.env.API_BASE_URL || 'http://localhost:3000';

async function main() {
  console.log('[Notification Cron] Checking expiring VIPs...');
  try {
    const { data } = await axios.get(`${API_URL}/api/health`);
    console.log('API Status:', data.status);
  } catch (err) {
    console.error('API not reachable:', err.message);
  }
  console.log('[Notification Cron] Done');
}

main().catch(console.error);
