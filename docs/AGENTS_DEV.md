# ISPLAY - Panduan Pengembangan Agent

## Agent Development Guide

### Backend Agent
```bash
# Development
cd /root/isplay-bot/backend
npm run dev        # Auto-reload with --watch

# Testing endpoints
curl http://localhost:3000/api/health
curl http://localhost:3000/api/dramas/providers

# Database migration
npm run migrate    # Run migration manually

# Add new provider:
# 1. Edit backend/src/config/providers.js
# 2. Add provider config with endpoints
# 3. Test with: curl http://localhost:3000/api/dramas/{providerId}/{endpoint}?lang=id
```

### Bot Agent
```bash
cd /root/isplay-bot/bot
npm run start
# Bot uses polling on Telegram API
# All data flows through backend API at localhost:3000
```

### Web Agent
```bash
cd /root/isplay-bot/web
npm start    # Serves on port 5173
# Edit files in web/js/ and web/css/
# Test Telegram Mini Apps via https://t.me/isplay_plus_bot
```

### Admin Agent
```bash
# Open /root/isplay-bot/admin/index.html in browser
# Login with JWT token from backend
# Manage platform via admin UI
```

## Adding New Features

1. **New API Endpoint:** Add route in `backend/src/routes/`, logic in `backend/src/services/`
2. **New Provider:** Add config in `backend/src/config/providers.js`
3. **New Bot Command:** Add handler in `bot/src/index.js`
4. **New Web Page:** Add render function in `web/js/app.js`
5. **New Admin Feature:** Add section in `admin/index.html`

## Testing Flow

```bash
# 1. Start backend
cd /root/isplay-bot/backend && node src/index.js

# 2. Start bot (in another terminal)
cd /root/isplay-bot/bot && node src/index.js

# 3. Start web
cd /root/isplay-bot/web && npx serve . -p 5173

# 4. Run health check
node /root/isplay-bot/scripts/health-check.js
```

## Common Tasks

### Clear Cache
```bash
curl -X POST http://localhost:3000/api/admin/cache/clear \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{"provider": "dramabox"}'
```

### Grant VIP
```bash
curl -X POST http://localhost:3000/api/vip/grant \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <admin_token>" \
  -d '{"userId": 1, "packageType": "monthly", "notes": "Welcome bonus"}'
```

### Send Broadcast
```bash
curl -X POST http://localhost:3000/api/admin/broadcast \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <admin_token>" \
  -d '{"title": "Promo Spesial!", "body": "Dapatkan diskon 50% VIP bulan ini!"}'
```
