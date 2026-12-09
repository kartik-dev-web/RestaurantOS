// Stripe payments via hosted Checkout.
// Runs in TEST MODE only (sk_test_ / rk_test_ keys) unless STRIPE_ALLOW_LIVE=true is set explicitly.
const { Order, Payment } = require('./models');
const { HttpError } = require('./middleware');

const secretKey = () => process.env.STRIPE_SECRET_KEY || '';
const isTestKey = () => /^(sk|rk)_test_/.test(secretKey());

// Live keys are refused unless explicitly allowed, so test mode can't be left by accident.
const enabled = () => ({
  stripe: !!secretKey() && (isTestKey() || process.env.STRIPE_ALLOW_LIVE === 'true'),
  testMode: isTestKey(),
});

let client = null;
let clientKey = null;
const stripe = () => {
  if (!client || clientKey !== secretKey()) {
    client = require('stripe')(secretKey(), { maxNetworkRetries: 2, timeout: 15000 });
    clientKey = secretKey();
  }
  return client;
};

const idOf = (x) => (typeof x === 'string' ? x : x?.id) || undefined;

// Public base URL the customer is sent back to after Checkout.
function appBase(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  const proto = (req.get('x-forwarded-proto') || req.protocol).split(',')[0].trim();
  // Local dev: the API listens on :5000 behind the Vite dev server on :5173.
  return `${proto}://${req.get('host')}`.replace('localhost:5000', 'localhost:5173');
}

/**
 * The only place a payment becomes SUCCEEDED. Idempotent: replays/duplicates are no-ops.
 * Amount and currency must match what we stored when the payment was created.
 */
async function settle(payment, { providerPaymentId, amount, currency }) {
  if (amount !== payment.amount || String(currency).toUpperCase() !== payment.currency) {
    await Payment.updateOne({ _id: payment._id, status: 'CREATED' }, { status: 'FAILED', failureReason: 'AMOUNT_MISMATCH' });
    console.error('payment amount mismatch', String(payment._id), amount, currency);
    return false;
  }
  const claimed = await Payment.findOneAndUpdate(
    { _id: payment._id, status: { $ne: 'SUCCEEDED' } },
    { status: 'SUCCEEDED', providerPaymentId, verifiedAt: new Date() },
    { new: true },
  );
  if (!claimed) return true; // already settled

  const filter = { _id: payment.orderId, restaurantId: payment.restaurantId };
  await Order.updateOne({ ...filter, paymentStatus: 'UNPAID' }, { $set: { paymentStatus: 'PAID', paymentMethod: 'STRIPE', paidAt: new Date() } });
  // Already served: the order is complete now.
  await Order.updateOne({ ...filter, status: 'SERVED' }, { $set: { status: 'PAID' }, $push: { history: { from: 'SERVED', to: 'PAID', by: 'online payment' } } });
  // Paid after cancellation: keep the money trail visible for a manual refund in the Stripe dashboard.
  if (await Order.exists({ ...filter, status: 'CANCELLED' })) {
    await Payment.updateOne({ _id: payment._id }, { needsRefund: true });
    console.warn('payment received for cancelled order, refund needed', String(payment._id));
  }
  return true;
}

/** Creates a Checkout Session for the stored order total and returns the hosted payment page URL. */
async function createCheckout(req, order, payment, restaurant) {
  const token = req.headers['x-table-token'];
  const back = `${appBase(req)}/r/${encodeURIComponent(restaurant.slug)}/t/${encodeURIComponent(token)}`;
  const meta = { paymentId: String(payment._id), orderId: String(order._id), restaurantId: String(order.restaurantId) };
  try {
    const session = await stripe().checkout.sessions.create({
      mode: 'payment',
      line_items: [{
        quantity: 1,
        price_data: {
          currency: payment.currency.toLowerCase(),
          unit_amount: payment.amount,
          product_data: { name: `${restaurant.name} - Order #${order.orderNumber} (Table ${order.tableNumber})` },
        },
      }],
      client_reference_id: String(payment._id),
      metadata: meta,
      payment_intent_data: { description: `Order #${order.orderNumber} - Table ${order.tableNumber}`, metadata: meta },
      // {CHECKOUT_SESSION_ID} is filled in by Stripe; the page then asks the server to verify it.
      success_url: `${back}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: back,
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
    }, { idempotencyKey: `checkout_${payment._id}` });
    await Payment.updateOne({ _id: payment._id }, { providerOrderId: session.id });
    return { url: session.url };
  } catch (e) {
    await Payment.updateOne({ _id: payment._id }, { status: 'FAILED', failureReason: 'CHECKOUT_CREATE_FAILED' });
    if (e?.code === 'amount_too_small') {
      throw new HttpError(400, 'AMOUNT_TOO_SMALL', 'This order is below the minimum for online payment. Please pay at the table.');
    }
    console.error('stripe checkout error', e?.type, e?.code, e?.message);
    throw new HttpError(502, 'PROVIDER_ERROR', 'Could not start the payment, please try again');
  }
}

/**
 * Re-fetches the Checkout Session from Stripe (authenticated with our secret key) and settles it if paid.
 * Used when the customer returns from Checkout, and as the fallback for webhooks. The browser's word is never used.
 */
async function verifyCheckout(payment) {
  let s;
  try {
    s = await stripe().checkout.sessions.retrieve(payment.providerOrderId);
  } catch (e) {
    console.error('stripe retrieve error', e?.type, e?.code, e?.message);
    throw new HttpError(502, 'PROVIDER_ERROR', 'Could not confirm the payment yet, please refresh in a moment');
  }
  if (s.metadata?.paymentId !== String(payment._id)) throw new HttpError(400, 'BAD_SESSION', 'Payment verification failed');
  if (s.payment_status === 'paid') {
    return { settled: await settle(payment, { providerPaymentId: idOf(s.payment_intent), amount: s.amount_total, currency: s.currency }) };
  }
  if (s.status === 'expired') {
    await Payment.updateOne({ _id: payment._id, status: 'CREATED' }, { status: 'FAILED', failureReason: 'EXPIRED' });
    return { settled: false, status: 'expired' };
  }
  return { settled: false, status: 'pending' };
}

/** Webhook entry point. `event` has already passed signature verification. */
async function handleStripeEvent(event) {
  const s = event.data?.object;
  if (!s?.id) return;
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      if (s.payment_status !== 'paid') return; // delayed payment method: wait for async_payment_succeeded
      const payment = await Payment.findOne({ provider: 'STRIPE', providerOrderId: s.id });
      if (!payment) { console.error('stripe webhook: unknown session', s.id); return; }
      await settle(payment, { providerPaymentId: idOf(s.payment_intent), amount: s.amount_total, currency: s.currency });
      return;
    }
    case 'checkout.session.expired':
    case 'checkout.session.async_payment_failed':
      await Payment.updateOne(
        { provider: 'STRIPE', providerOrderId: s.id, status: 'CREATED' },
        { status: 'FAILED', failureReason: event.type === 'checkout.session.expired' ? 'EXPIRED' : 'PAYMENT_FAILED' },
      );
      return;
    default:
  }
}

/**
 * Webhook fallback for when the platform consumed the raw body so the signature can't be checked:
 * the request is treated as a hint only. We look the session id up in our own database (so only a real,
 * still-pending checkout can trigger anything) and then ask Stripe itself for the truth.
 */
async function syncSessionById(id) {
  if (typeof id !== 'string' || !/^cs_[A-Za-z0-9_]{10,200}$/.test(id)) return false;
  const payment = await Payment.findOne({ provider: 'STRIPE', providerOrderId: id, status: 'CREATED' });
  if (!payment) return false;
  await verifyCheckout(payment);
  return true;
}

/** Best effort: close any still-open Checkout pages for an order that was just cancelled. */
async function expireOpenCheckouts(orderId, restaurantId) {
  if (!enabled().stripe) return;
  try {
    const open = await Payment.find({ orderId, restaurantId, provider: 'STRIPE', status: 'CREATED', providerOrderId: { $type: 'string' } }).lean();
    await Promise.all(open.map(async (p) => {
      try {
        await stripe().checkout.sessions.expire(p.providerOrderId);
        await Payment.updateOne({ _id: p._id, status: 'CREATED' }, { status: 'FAILED', failureReason: 'ORDER_CANCELLED' });
      } catch (e) {
        // Already completed or expired: the webhook / needsRefund flag covers it.
        console.warn('could not expire checkout session', p.providerOrderId, e?.code || e?.message);
      }
    }));
  } catch (e) {
    console.warn('expireOpenCheckouts failed', e?.message);
  }
}

module.exports = { enabled, stripe, settle, createCheckout, verifyCheckout, handleStripeEvent, syncSessionById, expireOpenCheckouts };
