// Mounted BEFORE express.json() with a raw-body parser: Stripe signs the exact bytes it sends.
const router = require('express').Router();
const pay = require('../payments');
const { ah } = require('../middleware');

router.post('/stripe', ah(async (req, res) => {
  if (!pay.enabled().stripe) return res.status(503).json({ error: { code: 'DISABLED', message: 'Stripe not configured' } });

  if (Buffer.isBuffer(req.body)) {
    if (!process.env.STRIPE_WEBHOOK_SECRET) return res.status(503).json({ error: { code: 'DISABLED', message: 'Webhook secret not configured' } });
    let event;
    try {
      event = pay.stripe().webhooks.constructEvent(req.body, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
    } catch {
      return res.status(400).json({ error: { code: 'BAD_SIGNATURE', message: 'Invalid signature' } });
    }
    await pay.handleStripeEvent(event); // throws -> 500 -> Stripe retries
    return res.json({ received: true });
  }

  // The platform consumed the raw body, so the signature can't be checked. Use the call as a hint only:
  // nothing in the body is trusted; the session is looked up in our DB and then fetched from Stripe.
  console.warn('stripe webhook: raw body unavailable, re-fetching the session from Stripe instead');
  await pay.syncSessionById(req.body?.data?.object?.id);
  res.json({ received: true });
}));

module.exports = router;
