# RestaurantOS — System Architecture

## 1. Key decisions (and where they depart from the brief)

| Brief says | Decision | Why |
|---|---|---|
| "Relational database using MongoDB" + Prisma | **MongoDB + Mongoose** (not Prisma, no SQL-style FKs) | Prisma's Mongo support has no migrations (only `db push`), limited transactions/relations. Mongoose gives schema validation, indexes, and multi-document transactions (requires a replica set — Docker compose runs a single-node replica set). "Foreign keys" become ObjectId refs + app-level integrity checks; "migrations" become versioned scripts (`migrate-mongo`). |
| Deploy on Vercel | **Frontend (Next.js) on Vercel; API + Socket.IO + BullMQ worker on a persistent host** (Railway / Render / Fly.io) | Vercel serverless can't hold WebSocket connections or run long-lived BullMQ workers. Splitting keeps the stack intact. |
| Tailwind "3D website on scroll" | Applied to the **marketing site + customer menu hero** only (CSS 3D transforms + scroll-driven animation, `framer-motion`; optional `three`/R3F for one hero scene). Dashboards/KDS stay flat and fast. | 3D in operational screens hurts speed and legibility on kitchen displays. |
| Customer role | Customers are **anonymous sessions bound to a table** by default; optional phone/email login for loyalty. | Nobody logs in to order food. |

## 2. Monorepo layout (pnpm workspaces + Turborepo)

```
restaurant-os/
├─ apps/
│  ├─ web/            # Next.js 15 (App Router, TS, Tailwind, shadcn/ui)
│  │   ├─ (marketing)/        public site, 3D scroll
│  │   ├─ (customer)/r/[slug]/t/[tableToken]/   QR ordering, mobile-first, own design system
│  │   ├─ (admin)/admin/      owner/manager dashboard
│  │   ├─ (kds)/kitchen/      large-touch KDS
│  │   └─ (staff)/floor/      waiter floor map
│  ├─ api/            # Express + TS REST API + Socket.IO server
│  └─ worker/         # BullMQ workers (email, PDF, reminders, notifications)
├─ packages/
│  ├─ shared/         # Zod schemas, DTO types, enums, permission matrix (used by web+api)
│  ├─ ui/             # shared shadcn-based primitives + two themes (ops / customer)
│  └─ config/         # eslint, tsconfig, tailwind presets
├─ infra/             # docker-compose (mongo replset, redis, mailhog), CI
└─ docs/
```

## 3. Backend modules (apps/api/src/modules)

`auth, users, restaurants, settings, staff, tables, qr, menu (categories/items/variants/allergens), stations, orders, kitchen, requests, billing, payments (providers/razorpay, providers/stripe, webhooks), coupons, loyalty, games (registry + game plugins), reviews, notifications, analytics, audit, customers`

Layering per module: `routes → controller → service → repository (Mongoose)`; validation by Zod middleware; no business logic in controllers.

### Cross-cutting
- **Multi-tenancy:** every tenant-owned document carries `restaurantId`. A `tenantScope` Mongoose plugin injects `restaurantId` into all queries/updates/aggregates from `AsyncLocalStorage` request context and **throws if absent**. `restaurantId` comes from the verified JWT (staff) or the table QR token (customers) — never from client body. Compound indexes lead with `restaurantId`. Cross-tenant tests are mandatory in CI.
- **AuthN:** short-lived access JWT (15 min) + rotating refresh token (httpOnly, secure cookie, hashed in DB, reuse detection). Passwords: argon2id. Customer table sessions: signed, short-lived `tableSession` token minted from the QR token.
- **AuthZ (RBAC):** `SUPER_ADMIN > OWNER > MANAGER > {WAITER, KITCHEN} ; CUSTOMER`. Permission matrix lives in `packages/shared` (`orders:update_status`, `menu:write`, `billing:refund`…). Middleware `requirePermission()`; Super Admin crosses tenants only via explicit, audited impersonation.
- **Security:** helmet, strict CORS allow-list, `express-rate-limit` backed by Redis (tighter on auth, QR session, order create), Zod on all inputs, NoSQL-injection sanitisation (reject `$`-keys), audit log for admin mutations, pino logging with request IDs, secrets only via env, nothing secret in `NEXT_PUBLIC_*`.
- **Order integrity:** server recomputes all prices/taxes from DB at order time (client prices ignored). Customers can modify only their own order while status is `PENDING`; later changes need staff.

## 4. Real-time (Socket.IO)

- Redis adapter so multiple API instances work.
- Namespaces/rooms: `r:{restaurantId}:kitchen`, `…:kitchen:{stationId}`, `…:floor`, `…:admin`, `table:{tableId}` (customer), `games:{sessionId}`.
- Auth in the handshake (JWT or tableSession); room joins are server-decided, not client-requested.
- **Reliability:** every event carries `{eventId, seq, restaurantId, ts}`. Clients dedupe by `eventId`; on reconnect they send `lastSeq` and the server replays from a Redis stream (capped), falling back to a REST re-sync. State changes are always written to Mongo first, then emitted (outbox pattern via transaction + post-commit emit). Order status transitions are guarded by a state machine and optimistic `version` field → duplicate/out-of-order updates are no-ops.
- Events: `order.created|updated|status_changed`, `kitchen.item_status`, `request.created|resolved`, `table.status_changed`, `payment.status_changed`, `notification.new`, `game.*`.

## 5. Background jobs (BullMQ + Redis)

Queues: `email`, `receipt-pdf`, `notifications`, `reminders` (repeatable: unpaid-bill nudge, review request), `webhooks-retry`, `analytics-rollup`. Idempotent job IDs, exponential backoff, dead-letter handling, Bull Board (admin-only) for visibility.

## 6. Payments (trust model)

```
PaymentProvider interface: createCheckout(bill, split) · verifyWebhook(rawBody, sig) · fetchPayment(id) · refund()
 ├─ RazorpayProvider  (orders API, HMAC signature verify, UPI/cards/wallets)
 └─ StripeProvider    (PaymentIntents, constructEvent webhook verify)
 + CashRecorder (staff-authenticated, audited)
```
- Client success callbacks are **never** trusted. A `Payment` becomes `SUCCEEDED` only inside the webhook handler after signature verification **and** server-side amount/currency/orderId match (optionally re-fetch from provider).
- Webhook handler: raw-body route, idempotent on provider event ID (unique index), transactional update of `Payment` → `BillSplit` → `Bill` → `Order.paymentStatus`, then emit `payment.status_changed`, enqueue receipt + review-request jobs.
- Bill is `PAID` only when sum of succeeded payments ≥ total.

## 7. Frontend design strategy

- Two distinct design systems from one component base: **Ops theme** (dense, Linear/Stripe-style, light/dark, `Geist`/`Inter` + tabular numerals) vs **Customer theme** (warm, image-led, large type, per-restaurant brand colour from settings, 3D-scroll hero).
- Data layer: TanStack Query + typed API client generated from OpenAPI; Socket events patch the query cache.
- KDS: fixed high-contrast layout, 48px+ touch targets, audible alert, wake-lock, offline banner.
- Every screen: loading skeleton, empty state, error state, toasts (sonner), a11y (Radix primitives, focus management, contrast AA).

## 8. Testing & quality
Vitest (unit) + Supertest with `mongodb-memory-server` replset (integration) + Playwright (e2e: scan → order → kitchen → pay). Mandatory suites: tenant isolation, RBAC matrix, payment webhook (forged signature, replay, amount mismatch), order state machine. ESLint, Prettier, Husky, GitHub Actions.

## 9. Deployment
- Vercel: `apps/web`. Railway/Render/Fly: `apps/api` + `apps/worker` (same image, different command). MongoDB Atlas (M10+ for transactions in prod), Upstash/Redis Cloud, Cloudinary, Resend/SMTP. Preview envs per PR; secrets in platform env stores.
