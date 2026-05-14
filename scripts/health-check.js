const axios = require('axios');
require('dotenv').config({ path: require('path').resolve(__dirname, '../backend/.env') });

const API_URL = process.env.API_BASE_URL || 'http://localhost:3000';

async function main() {
  console.log('[Health Check] Checking all providers...');
  try {
    const { data } = await axios.get(`${API_URL}/api/dramas/providers/health`);
    const results = data.data || [];
    const healthy = results.filter(r => r.healthy).length;
    const total = results.length;
    console.log(`Providers: ${healthy}/${total} healthy`);

    results.filter(r => !r.healthy).forEach(r => {
      console.warn(`  [DOWN] ${r.name}: ${r.error}`);
    });
  } catch (err) {
    console.error('Health check failed:', err.message);
  }
  console.log('[Health Check] Done');
}

main().catch(console.error);
