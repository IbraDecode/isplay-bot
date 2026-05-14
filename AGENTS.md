# ISPLAY - Sistem VIP Drama Platform

## Project Overview
Platform streaming short drama premium seperti DramaBox, ReelShort, ShortMax.
Backend API sebagai pusat logic, Telegram Bot & Mini Apps sebagai frontend.

## Architecture
```
Backend API (Express.js) ──► Database (SQLite/PostgreSQL)
     │
     ├──► Telegram Bot (node-telegram-bot-api)
     ├──► Mini Apps / Web (React/Vite)
     ├──► Admin Panel (React)
     └──► Provider Adapters (23 drama sources)
```

## Directory Structure
```
/root/isplay-bot/
├── backend/           # API utama - semua logic disini
│   ├── src/
│   │   ├── config/
│   │   ├── database/
│   │   ├── providers/    # 23 adapter drama source
│   │   ├── services/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── utils/
│   │   └── index.js
│   └── ecosystem.config.js
├── bot/               # Telegram Bot client
│   ├── src/
│   └── ecosystem.config.js
├── web/               # Mini Apps frontend
├── admin/             # Admin panel
├── docs/              # Dokumentasi
├── scripts/           # Utility scripts
└── config/            # Shared configs
```

## Agent Instructions

### Backend Agent
- Build Express.js API with clean architecture
- All provider adapters in backend/src/providers/
- Cache system with 2-hour TTL
- Rate limiting, request deduplication
- MustikaPay payment integration
- VIP subscription management
- Telegram initData validation
- JWT authentication for admin

### Bot Agent
- Telegram bot using node-telegram-bot-api
- Only frontend interface - no direct DB access
- All API calls go through backend
- Inline keyboards, dynamic menus
- Payment flow integration

### Web Agent
- React/Vite + Tailwind CSS
- Telegram WebApp SDK integration
- Modern dark mode UI
- Adaptive video player
- Responsive mobile-first design

### Admin Agent
- Dashboard with analytics
- User & VIP management
- Payment monitoring
- Provider health dashboard
- Broadcast system

## Database Tables
- users, vip_subscriptions, payments, payment_logs
- bookmarks, continue_watching, watch_history
- notifications, provider_cache, stream_cache
- admin_logs, analytics, referrals, redeem_codes
- provider_health_logs

## API Design
- /api/auth/* - Authentication
- /api/dramas/* - Drama content (proxied from providers)
- /api/vip/* - VIP management
- /api/payment/* - Payment processing
- /api/user/* - User profile & preferences
- /api/admin/* - Admin operations
- /api/webhook/* - External webhooks

## Security
- All secrets via environment variables
- No hardcoded API keys
- Rate limiting on all endpoints
- Telegram initData validation
- CORS protection
- Premium route middleware
- Secure payment callback validation
- Source API hidden from frontend

## PM2 Processes
1. backend-api - Express server (port 3000)
2. telegram-bot - Bot client
3. notification-cron - Notification scheduler
4. provider-health - Provider health checker
