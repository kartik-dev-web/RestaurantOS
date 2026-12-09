# RestaurantOS — API Structure (`/api/v1`, OpenAPI at `/api/docs`)

Auth legend: 🌐 public · 🪑 table-session · 🔑 staff JWT (permission in brackets)

## Auth
`POST /auth/register-restaurant` 🌐 · `POST /auth/login` · `POST /auth/refresh` · `POST /auth/logout` · `POST /auth/forgot-password` · `POST /auth/reset-password` · `GET /auth/me`

## Customer (QR) — `/public`
- `POST /public/session` 🌐 body `{qrToken}` → tableSession JWT + restaurant/table info
- `GET /public/menu` 🪑 categories, items, variants, allergens, offers
- `POST /public/orders` 🪑 · `GET /public/orders/:id` 🪑 · `PATCH /public/orders/:id` 🪑 (PENDING only)
- `POST /public/requests` 🪑 (call waiter/water/bill) · `GET /public/wifi` 🪑
- `GET /public/loyalty` · `POST /public/loyalty/redeem` 🪑 · `GET /public/rewards`
- `GET /public/bill` · `POST /public/bill/split` · `POST /public/bill/pay` (returns provider checkout) 🪑
- `POST /public/reviews` 🪑 (only after PAID) · `GET /public/games` · `POST /public/games/:key/sessions` · `POST /public/games/sessions/:id/join`

## Admin (🔑) — all tenant-scoped
- `restaurants/me` GET/PATCH [settings:write] · `settings` GET/PATCH
- `staff` CRUD [staff:write], `PATCH staff/:id/assign-tables`
- `tables` CRUD [tables:write] · `tables/:id/qr` (GET png/svg/pdf, POST regenerate) · `tables/qr/bulk.zip`
- `menu/categories` CRUD · `menu/items` CRUD + `PATCH :id/availability` · `menu/items/:id/variants` CRUD · `allergens` CRUD · `stations` CRUD · image upload signature `POST /uploads/sign`
- `coupons` CRUD · `rewards` CRUD
- `orders` GET list/filter · `orders/:id` · `PATCH orders/:id/status` [orders:update_status] · `orders/:id/cancel`
- `customers` GET/PATCH · `reviews` GET, `POST reviews/:id/reply`
- `analytics/overview|revenue|popular-items|prep-time|peak-hours|reviews` (date range)
- `audit-logs` GET [audit:read]

## Kitchen (🔑 kitchen)
`GET /kitchen/orders?station=` · `PATCH /kitchen/orders/:id/accept|preparing|ready` · `PATCH /kitchen/items/:id/status`

## Floor / Waiter (🔑 waiter)
`GET /floor/tables` · `PATCH /floor/tables/:id/status` · `POST /floor/tables/:id/assign` · `GET /floor/requests` · `PATCH /floor/requests/:id/ack|resolve` · `PATCH /floor/orders/:id/served` · `POST /floor/payments/cash` [payments:cash]

## Billing & payments
`POST /bills/:id/apply-coupon` · `POST /bills/:id/tip` · `GET /bills/:id/receipt.pdf` · `POST /bills/:id/email-receipt` (queued) · `POST /payments/:id/refund` [billing:refund]
**Webhooks (raw body, signature-verified, idempotent):** `POST /webhooks/razorpay`, `POST /webhooks/stripe`

## Super Admin
`GET/POST/PATCH /platform/restaurants` · `POST /platform/impersonate/:restaurantId` (audited) · `GET /platform/metrics`

## Socket.IO events (server → client)
`order:created|updated|status` · `kitchen:ticket` · `request:created|resolved` · `table:status` · `payment:status` · `notification:new` · `game:state`.
Client → server: `join` (server validates), `ack` (eventId), `resume` (lastSeq).

## Conventions
JSON envelope `{data, meta}` / `{error:{code,message,details}}`; cursor pagination; `Idempotency-Key` header required on `POST /public/orders` and payment-create; Zod schemas shared from `packages/shared`.
