# 🍽️ RestaurantOS

**QR table ordering for restaurants.** Guests scan a code, order and pay from their phone; the kitchen, waiters and owner each get a live, role-based view. A full-stack **MERN** app built to deploy on **Vercel**.

![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Node](https://img.shields.io/badge/Node-20+-339933?logo=nodedotjs&logoColor=white)
![Stripe](https://img.shields.io/badge/Stripe-Checkout%20(test%20mode)-635BFF?logo=stripe&logoColor=white)
![Vercel](https://img.shields.io/badge/Deployed%20on-Vercel-000000?logo=vercel&logoColor=white)

**Live demo:** https://client-kartik-1036.vercel.app (sign in with one of the demo logins shown on the login page)

<img src="docs/screenshots/landing.png" width="860" alt="Landing page">

<table>
  <tr>
    <td valign="middle"><img src="docs/screenshots/guest-menu.png" width="200" alt="Guest menu on a phone"></td>
    <td valign="middle"><img src="docs/screenshots/guest-order.png" width="200" alt="Live order status with pay-online button"></td>
    <td valign="middle"><img src="docs/screenshots/kitchen-board.png" width="430" alt="Kitchen board"></td>
  </tr>
</table>

## Try it in 60 seconds

1. Run `npm run seed` once, then sign in at `/login` as `owner@demo.test` (password = `SEED_PASSWORD`). Or press **Create a restaurant** to start from scratch.
2. Open **Tables & QR**, press **Open** on a table (or scan its QR code with your phone), add a few dishes and press **Place order**.
3. Log in as `kitchen@demo.test` and go **Accept → Start preparing → Mark ready**. The guest's screen updates by itself.
4. Log in as `waiter@demo.test`: **Mark served → Mark paid**. Back as the owner, today's revenue now includes the sale.

When Stripe test keys are configured on the server, the guest also gets **Pay online (card)**; use the test card `4242 4242 4242 4242`. No real money moves.

## What it does

**Guests** (no app, no login): scan the table's QR code → browse the menu with photos and veg / non-veg markers → order with notes → follow the order live → cancel while it is still pending → pay by card.

**Staff** (each role sees only what it needs):

| Role | What they can do |
|---|---|
| **Kitchen** | Kitchen board: accept an order, start preparing, mark ready |
| **Waiter** | Mark orders served, take cash / card at the table |
| **Manager** | Everything on the board (including cancelling), plus menu, tables and QR codes, dashboard |
| **Owner** | Everything above, plus staff accounts |

**Back office:** categories and menu items with an availability switch, tables with printable QR codes (a "Reset QR" button revokes a printed code), and a dashboard with orders today, active orders, paid revenue and 30-day best sellers.

**Multi-tenant:** many restaurants live in one database, fully isolated from each other.

## How it fits together

```mermaid
flowchart LR
  subgraph Browser
    G["Guest phone<br/>(scans the table QR)"]
    S["Staff app<br/>(owner, manager, waiter, kitchen)"]
  end
  subgraph Vercel
    SPA["React SPA<br/>static files"]
    API["Express API<br/>one serverless function"]
  end
  DB[("MongoDB Atlas")]
  STRIPE["Stripe Checkout<br/>(test mode)"]

  G --> SPA
  S --> SPA
  G -- "signed table token" --> API
  S -- "JWT + role" --> API
  API --> DB
  API -- "create session / verify" --> STRIPE
  STRIPE -- "webhook" --> API
```

One repo, one Vercel project: the SPA is served as static files and `/api/*` is rewritten to the Express app (`vercel.json`, `api/index.js`).

### Order lifecycle

```mermaid
stateDiagram-v2
  [*] --> PENDING: guest orders
  PENDING --> ACCEPTED: kitchen
  PENDING --> CANCELLED: guest or manager
  ACCEPTED --> PREPARING: kitchen
  ACCEPTED --> CANCELLED: manager
  PREPARING --> READY: kitchen
  PREPARING --> CANCELLED: manager
  READY --> SERVED: waiter
  SERVED --> PAID: waiter takes payment, or automatic if paid online
  PAID --> [*]
```

## Engineering highlights

- **Tenant isolation by construction.** `restaurantId` is always derived from the verified token and the user's database record, never from the request body or URL. Guest access uses signed table tokens that carry the table, the restaurant and a QR version, so a printed code can be revoked.
- **The server owns the money.** Prices and tax are recomputed from the database on every order, amounts are integer minor units (paise / cents), and the Stripe amount comes from the stored order, never from the browser.
- **Payments you can trust.** A payment becomes `SUCCEEDED` only from a signature-verified webhook or after the server re-fetches the Checkout Session from Stripe itself. Settling is idempotent and checks amount and currency, so replays and duplicates do nothing. Test mode is enforced: non-test keys are refused unless explicitly allowed.
- **Race-safe state machine.** Transitions and the roles allowed to trigger them live in one file (`server/orderFlow.js`). Updates are compare-and-set on the previous status, so two staff members clicking at once can't double-apply, and an idempotency key (backed by a partial unique index) stops double-submitted orders.
- **Built for serverless.** Mongoose connection cached across warm invocations, a webhook route that gets the raw request body, and short polling (5 s, paused when the tab is hidden) instead of WebSockets, which Vercel functions can't hold.
- **Rate limiting that works on serverless.** Counters live in MongoDB (`server/rateLimit.js`), so every function instance shares them, and a TTL index clears old windows. Limits: 20 logins per 15 minutes and 5 sign-ups per hour per IP, 30 guest writes per table and 300 per IP every 10 minutes, and 150 staff writes per minute. Polling reads are never counted. IPs are hashed before they are stored, the check fails open if the database is unreachable, and `RATE_LIMIT=off` disables it.
- **Security basics.** helmet, zod validation on every request body, bcrypt password hashing (with a dummy hash compare so login timing doesn't reveal which emails exist), password hashes excluded from queries by default, request size limits, and consistent JSON errors.

## Tech stack

| Layer | Choice |
|---|---|
| Database | MongoDB Atlas, Mongoose 8 |
| API | Express 4, zod, helmet, jsonwebtoken, bcryptjs |
| Frontend | React 18, Vite 6, React Router 6, qrcode.react |
| Payments | Stripe Checkout (hosted page), test mode |
| Hosting | Vercel (static SPA + one serverless function), Atlas free tier |
| Runtime | Node.js 20+ |

<details>
<summary><b>More screenshots</b></summary>
<br>

**Owner dashboard**

<img src="docs/screenshots/dashboard.png" width="760" alt="Owner dashboard with today's orders, active orders, paid revenue and best sellers">

**Menu management**

<img src="docs/screenshots/menu.png" width="760" alt="Menu management with categories, add-item form and item list">

**Tables and printable QR codes**

<img src="docs/screenshots/tables-qr.png" width="760" alt="Tables page with a QR code for every table">

</details>

## Project structure

```
api/index.js          Vercel entry point (exports the Express app)
server/
  app.js              Express app: helmet, routes, error handler
  db.js               cached Mongoose connection
  models/index.js     schemas (Restaurant, User, Category, MenuItem, Table, Order, Payment)
  middleware.js       staff auth, table auth, validation, error handling
  orderFlow.js        order state machine + which role may do what
  payments.js         Stripe Checkout and payment settlement
  sample.js           sample restaurant used by `npm run seed`
  routes/             auth · admin · public (guests) · webhooks
  seed.js             permanent sample restaurant for local development
client/src/
  pages/              Landing, Customer (guest ordering page), staff screens
  auth.jsx            login session
docs/                 original design notes and screenshots
vercel.json           build command and rewrites
```

## Run locally

You need Node 20+ and a MongoDB database (a free Atlas cluster, or a local `mongodb://127.0.0.1:27017/restaurantos`).

```powershell
copy .env.example .env     # then set MONGODB_URI, JWT_SECRET, QR_SECRET
npm install
npm --prefix client install
npm run dev                # API on :5000, web on :5173 (proxied)
```

Open http://localhost:5173. `npm run seed` creates a permanent "Demo Bistro" with logins `owner@demo.test`, `manager@demo.test`, `waiter@demo.test` and `kitchen@demo.test` (password = `SEED_PASSWORD` from your `.env`). If you seed a public deployment, pick a throwaway password and set `VITE_DEMO_PASSWORD` to match, so visitors get one-click demo logins; anyone can then edit that restaurant.

## Deploy to Vercel

1. Create a free MongoDB Atlas cluster. Under Network Access allow `0.0.0.0/0` (Vercel's IPs change), then copy the connection string.
2. Push this folder to GitHub and import it in Vercel. Framework preset: **Other** (everything else comes from `vercel.json`).
3. Add the environment variables below, then deploy.
4. Open `/api/health` to check the API, then create a restaurant from the home page.
5. Put your URL at the top of this README.

| Variable | Needed? | Purpose |
|---|---|---|
| `MONGODB_URI` | yes | Atlas connection string (if it has no database name, `restaurantos` is used) |
| `JWT_SECRET` | yes | signs staff login tokens (long random string) |
| `QR_SECRET` | yes | signs table QR tokens (a different long random string) |
| `STRIPE_SECRET_KEY` | optional | a **test** key (`sk_test_...`) switches on "Pay online (card)" |
| `STRIPE_WEBHOOK_SECRET` | optional | verifies Stripe webhooks (recommended with Stripe) |
| `VITE_DEMO_PASSWORD` | optional | build-time; shows demo-login buttons on the login page for a seeded restaurant (use a throwaway password) |
| `RATE_LIMIT` | optional | set to `off` to disable rate limiting (e.g. for load tests) |
| `APP_URL` | optional | public URL, only needed behind a custom proxy |

Generate secrets with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

<details>
<summary><b>Setting up Stripe test payments</b></summary>
<br>

1. Stripe Dashboard → switch to **Test mode** → Developers → API keys → copy the **Secret key** into `STRIPE_SECRET_KEY`. No publishable key is needed (hosted Checkout).
2. Webhook (recommended): Developers → Webhooks → add the endpoint `https://<your-app>/api/webhooks/stripe` with the events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed` and `checkout.session.expired`, then put its signing secret in `STRIPE_WEBHOOK_SECRET`. Locally, `stripe listen --forward-to localhost:5000/api/webhooks/stripe` prints the secret.
3. Even without a webhook, a customer returning from Checkout is verified by the server (it asks Stripe for the session), so payments still complete. The webhook covers closed tabs and delayed payment methods.

Other behaviour: cancelling an order closes any open Checkout page for it; orders paid online show "Paid" and complete when served; a paid order can't be cancelled in the app (refund it in the Stripe dashboard), and money that still arrives for a cancelled order is flagged `needsRefund`. The Stripe key is platform-wide (one account for all restaurants) and amounts assume 2-decimal currencies, which is all the sign-up form offers.

</details>

<details>
<summary><b>API at a glance</b></summary>
<br>

| Area | Endpoints | Auth |
|---|---|---|
| Health | `GET /api/health` | none |
| Accounts | `POST /api/auth/register-restaurant`, `POST /api/auth/login`, `GET /api/auth/me` | none / Bearer |
| Guest | `GET /api/public/session`, `GET /api/public/menu`, `GET/POST /api/public/orders`, `POST /api/public/orders/:id/cancel`, `POST /api/public/orders/:id/pay`, `POST /api/public/payments/verify` | `x-table-token` |
| Staff | `/api/admin/categories`, `/items`, `/tables` (+ `/:id/regenerate-qr`), `/staff`, `/orders` (+ `PATCH /:id/status`), `/analytics/overview` | Bearer JWT + role |
| Stripe | `POST /api/webhooks/stripe` | Stripe signature |

Responses are `{ "data": ... }` or `{ "error": { "code", "message" } }`.

</details>

## Design notes vs. this build

`docs/` holds the original, larger design notes (`ARCHITECTURE.md`, `API.md`, `DATABASE.md`, `ROADMAP.md`) for a Next.js + Socket.IO + BullMQ/Redis version. This repository is the part of that design that fits a MERN app on Vercel's free tier:

| Design notes | This build | Why |
|---|---|---|
| Socket.IO realtime | Short polling (5 s) | Vercel functions can't hold WebSockets |
| BullMQ + Redis workers | none | no long-lived workers on Vercel |
| Next.js, TypeScript, pnpm monorepo | React + Vite, JavaScript, npm | the MERN stack |
| argon2id | bcryptjs | pure JavaScript, no native build step |
| Refresh tokens, Redis rate limits | 12 h access token, MongoDB-backed fixed-window rate limits | kept simple for a showcase |
| Razorpay + Stripe | Stripe Checkout in test mode, plus cash at the table | one provider is enough |
| Tips, refunds, loyalty, reviews, split bills | not built | see `docs/ROADMAP.md` |

## Known limits and next steps

- Payments run in Stripe **test mode** only, and there are no in-app refunds or tips.
- The boards refresh by polling. A hosted pub/sub service (Ably, Pusher, Supabase Realtime) would make them instant while keeping the API on Vercel.
- Rate limits are simple fixed windows counted per IP in MongoDB, so a determined attacker with many IPs can still get through. A dedicated edge service (Upstash, Vercel WAF) would be the next step for a real launch.
- Ideas: automated tests and CI, uploading dish photos instead of pasting a URL, per-restaurant Stripe accounts (Stripe Connect).

## Photo credits

The sample menu photos are from Wikimedia Commons under open licences (CC0, public domain, CC BY-SA), cropped to squares. Authors and licences are listed in [client/public/images/menu/CREDITS.md](client/public/images/menu/CREDITS.md). Replace them with your own photos for a real restaurant.
