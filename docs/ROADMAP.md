# RestaurantOS — Roadmap & External Services

Each phase ends with: working vertical slice, tests green, README/docs updated, nothing stubbed.

| Phase | Scope | Exit criteria |
|---|---|---|
| 1 | Monorepo (pnpm+Turbo), TS/ESLint/Prettier, `docker-compose` (Mongo replset, Redis, Mailpit), `packages/shared`, API/web/worker skeletons, CI, `.env.example`, health endpoints | `pnpm dev` boots all apps; CI passes |
| 2 | Mongoose models + tenant plugin + indexes, `migrate-mongo`, seed script | Seed runs; tenant-plugin tests prove no cross-tenant reads |
| 3 | Auth (argon2, JWT+refresh rotation), RBAC matrix, restaurant onboarding, audit log, rate limits, Swagger | RBAC + isolation test matrix green |
| 4 | Admin shell + design system (light/dark), menu/category/allergen/station/pricing CRUD, Cloudinary uploads, staff & settings | Owner can fully build a menu via UI |
| 5 | Tables CRUD, QR generate/revoke/download (PNG/SVG/PDF/ZIP), customer session + mobile menu + cart + order placement, 3D-scroll hero | Scan QR → place order (real API) |
| 6 | Order service + state machine, Socket.IO (auth, rooms, Redis adapter, replay/dedupe), notifications | Order appears live in admin; reconnect test passes |
| 7 | KDS (stations, timers, allergy flags, accept/prepare/ready, sound, touch layout) | Order flows to kitchen & back to waiter |
| 8 | Waiter floor map, table statuses, assistance requests, assignment, realtime alerts | Call-waiter highlights table live |
| 9 | Billing (taxes, tips, coupons, splits), provider abstraction, Razorpay + Stripe, webhooks, cash, PDF receipts, email jobs | Forged/replayed webhook tests pass; paid only via webhook |
| 10 | Loyalty + rewards, Wi-Fi info, games module (plugin registry; first: tic-tac-toe/trivia multiplayer, cross-table), reviews + admin ratings, analytics dashboards | Review gated on paid; analytics from real data |
| 11 | Playwright e2e, load test (k6), security pass (OWASP checklist, dependency audit), perf, Sentry, deployment guides | E2E happy path green in CI; deployed preview |

**Risks:** tenant leakage (mitigated by plugin + tests), webhook race/duplication (idempotency keys + unique indexes), realtime drift (seq + resync), Mongo transactions on Atlas free tier (need M10+ in prod; replset locally).

## External services & configuration

| Service | Purpose | Needed env vars | Notes |
|---|---|---|---|
| MongoDB (Atlas prod / Docker local) | primary DB | `MONGODB_URI` | replica set required |
| Redis (Upstash / Redis Cloud / Docker) | BullMQ, rate limit, Socket.IO adapter, event replay | `REDIS_URL` | `maxmemory-policy noeviction` for BullMQ |
| Cloudinary | menu/logo images | `CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET` | signed uploads only |
| Razorpay | UPI/cards/wallets (India) | `RAZORPAY_KEY_ID/KEY_SECRET/WEBHOOK_SECRET` | test mode keys to start; public webhook URL needed |
| Stripe | cards/wallets (global) | `STRIPE_SECRET_KEY/WEBHOOK_SECRET`, `STRIPE_PUBLISHABLE_KEY` | Stripe CLI for local webhooks |
| Email (Resend/SES/SMTP) | receipts, resets | `SMTP_*` or `RESEND_API_KEY`, `MAIL_FROM` | Mailpit locally |
| Vercel | web hosting | `NEXT_PUBLIC_API_URL` | only non-secret public vars |
| Railway/Render/Fly | API + worker hosting | all server vars | needs WebSocket + sticky/Redis adapter |
| Sentry (optional) | error tracking | `SENTRY_DSN` | |
| Server-only | | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `QR_SIGNING_SECRET`, `CORS_ORIGINS` | |
