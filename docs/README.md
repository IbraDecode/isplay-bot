# ISPLAY Platform Documentation

## Architecture

```
Telegram Bot ──► Backend API (Express.js) ──► Database (SQLite/PostgreSQL)
     │                    │
     │                    ├──► Provider Adapters (23 drama sources)
     │                    ├──► MustikaPay (Payment Gateway)
     │                    ├──► Cache System (2h TTL)
     │                    └──► VIP System
     │
Mini Apps / Web ─────────┤
Admin Panel ─────────────┤
```

## Components

### 1. Backend API (port 3000)
**Path:** `/root/isplay-bot/backend/`
- Express.js server with clean architecture
- Routes: auth, dramas, vip, payment, user, admin, webhook, referral
- Services: provider, cache, payment, vip, user
- Middleware: auth (JWT/Telegram initData), rate limiting
- Database: SQLite with WAL mode, 16 tables

### 2. Telegram Bot
**Path:** `/root/isplay-bot/bot/`
- node-telegram-bot-api with polling
- Frontend only - no direct DB access
- Inline keyboards, dynamic menus
- Payment flow, referral, profile
- Inline search for dramas

### 3. Web Mini Apps
**Path:** `/root/isplay-bot/web/`
- Single-page app (HTML/CSS/JS)
- Telegram WebApp SDK integration
- Dark mode, mobile-first
- Adaptive video player with gestures
- All required pages: home, search, trending, bookmarks, profile, player, VIP

### 4. Admin Panel
**Path:** `/root/isplay-bot/admin/`
- Standalone single-page admin
- Dashboard, users, VIP, payments, providers, analytics
- Broadcast system, cache management
- JWT authentication

## API Endpoints

### Auth
- `POST /api/auth/telegram` - Login with Telegram initData
- `GET /api/auth/verify` - Verify JWT token

### Dramas (via providers)
- `GET /api/dramas/providers` - List providers
- `GET /api/dramas/home` - Home content
- `GET /api/dramas/trending` - Trending
- `GET /api/dramas/latest` - Latest
- `GET /api/dramas/popular` - Popular
- `GET /api/dramas/recommended` - Recommended
- `GET /api/dramas/search?q=` - Search
- `GET /api/dramas/drama/:id` - Drama detail
- `GET /api/dramas/drama/:id/episodes` - Episodes
- `GET /api/dramas/watch/:id/:ep` - Watch URL
- `GET /api/dramas/categories` - Categories
- `GET /api/dramas/languages` - Languages
- `GET /api/dramas/providers/health` - All provider health

### VIP
- `GET /api/vip/packages` - Available packages
- `GET /api/vip/status` - User VIP status (auth)
- `POST /api/vip/grant` - Grant VIP (admin)
- `POST /api/vip/revoke` - Revoke VIP (admin)
- `GET /api/vip/analytics` - VIP analytics (admin)

### Payment (MustikaPay)
- `POST /api/payment/create` - Create invoice (auth)
- `GET /api/payment/history` - User payment history (auth)
- `GET /api/payment/:refNo` - Check payment (auth)

### User
- `GET /api/user/profile` - User profile (auth)
- `GET /api/user/bookmarks` - List bookmarks (auth)
- `POST /api/user/bookmarks` - Add bookmark (auth)
- `DELETE /api/user/bookmarks/:provider/:dramaId` - Remove (auth)
- `GET /api/user/continue-watching` - Continue list (auth)
- `POST /api/user/continue-watching` - Update position (auth)

### Admin
- `GET /api/admin/dashboard` - Stats
- `GET /api/admin/users` - All users
- `GET /api/admin/payments` - All payments
- `POST /api/admin/broadcast` - Send broadcast
- `POST /api/admin/cache/clear` - Clear cache
- `GET /api/admin/analytics?range=` - Analytics

### Webhook
- `POST /api/webhook/payment` - MustikaPay callback

## Database Tables

| Table | Purpose |
|---|---|
| users | User accounts |
| vip_subscriptions | VIP subscriptions |
| payments | Payment transactions |
| payment_logs | Payment event audit |
| bookmarks | User bookmarks |
| continue_watching | Watch progress |
| watch_history | Viewing history |
| notifications | User notifications |
| provider_cache | API response cache |
| stream_cache | Video URL cache |
| admin_logs | Admin activity audit |
| analytics | Usage analytics |
| referrals | Referral tracking |
| redeem_codes | Voucher codes |
| provider_health_logs | Provider monitoring |

## 23 Drama Providers

1. StarShort - `https://drakula.dramabos.my.id`
2. DramaBite - `https://dramabite.dramabos.my.id`
3. FreeReels - `https://drakula.dramabos.my.id`
4. FunDrama - `https://drakula.dramabos.my.id`
5. MicroDrama - `https://drakula.dramabos.my.id`
6. BiliTV - `https://bilitv.dramabos.my.id`
7. Dramabox - `https://dramabox.dramabos.my.id`
8. DramaWave - `https://dramawave.dramabos.my.id`
9. NetShort - `https://netshort.dramabos.my.id`
10. iDrama - `https://idrama.dramabos.my.id`
11. Shortmax - `https://shortmax.dramabos.my.id`
12. GoodShort - `https://goodshort.dramabos.my.id`
13. Melolo - `https://melolo.dramabos.my.id`
14. ReelShort - `https://reelshort.dramabos.my.id`
15. FlickReels - `https://flickreels.dramabos.my.id`
16. StardustTV - `https://stardusttv.dramabos.my.id`
17. DotDrama - `https://dotdrama.dramabos.my.id`
18. RapidTV - `https://rapidtv.dramabos.my.id`
19. ShortWave - `https://shortwave.dramabos.my.id`
20. Dramanova - `https://dramanova.dramabos.my.id`
21. CubeTV - `https://cubetv.dramabos.my.id`
22. HappyShort - `https://happyshort.dramabos.my.id`
23. Reelife - `https://reelife.dramabos.my.id`

## Payment (MustikaPay)

| Method | Endpoint | Status |
|---|---|---|
| QRIS | `POST /api/createpay` | ✅ Working |
| E-Money (DANA/ShopeePay/OVO) | `POST /create/emoney` | ✅ Working |
| Virtual Account | `POST /create/va` | ⚠️ (need valid bank code) |
| Retail | `POST /create/retail` | Untested |
| Check Order | `GET /api/check-order/{ref_no}` | ⚠️ (path format may differ) |
| Payment Links | `POST /api/payment-links/create` | Untested |

## PM2 Processes

1. `backend-api` - Express server (port 3000)
2. `telegram-bot` - Bot client
3. `notification-cron` - Runs every 30 min
4. `provider-health` - Runs every 15 min

## Security

- All secrets via environment variables
- JWT authentication for API
- Telegram initData validation
- Rate limiting on all endpoints
- CORS protection
- Premium route middleware
- Secure payment callback via webhook
- Source API hidden from frontend
- Provider tokens never exposed

## Quick Start

```bash
# Install dependencies
cd /root/isplay-bot/backend && npm install
cd /root/isplay-bot/bot && npm install

# Setup environment
cp backend/.env.example backend/.env
# Edit .env with your settings

# Run with PM2
pm2 start ecosystem.config.js

# Or run individually
cd backend && node src/index.js &
cd bot && node src/index.js &
```

## Git Config

- Email: ibradecode@gmail.com
- Name: Ibra Decode
