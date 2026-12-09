const router = require('express').Router();
const { z } = require('zod');
const { Restaurant, Category, MenuItem, Order, Payment } = require('../models');
const { ah, parse, tableAuth, HttpError } = require('../middleware');
const pay = require('../payments');

router.use(tableAuth);

router.get('/session', (req, res) => {
  const { restaurant: r, table: t } = req;
  res.json({ data: {
    restaurant: { name: r.name, slug: r.slug, currency: r.currency },
    table: { number: t.number, label: t.label },
    payments: pay.enabled(),
  } });
});

router.get('/menu', ah(async (req, res) => {
  const restaurantId = req.restaurant._id;
  const [categories, items] = await Promise.all([
    Category.find({ restaurantId }).sort({ sort: 1, name: 1 }).lean(),
    MenuItem.find({ restaurantId, isAvailable: true }).sort({ name: 1 }).lean(),
  ]);
  res.json({ data: { categories, items } });
}));

const orderSchema = z.object({
  items: z.array(z.object({
    itemId: z.string().length(24),
    qty: z.number().int().min(1).max(20),
    note: z.string().trim().max(200).optional(),
  })).min(1).max(40),
  notes: z.string().trim().max(300).optional(),
});

router.post('/orders', ah(async (req, res) => {
  const body = parse(orderSchema, req.body);
  const key = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'].slice(0, 80) : undefined;
  const restaurantId = req.restaurant._id;

  if (key) {
    const dup = await Order.findOne({ restaurantId, idempotencyKey: key }).lean();
    if (dup) return res.status(200).json({ data: dup });
  }

  // Prices are always recomputed from the DB; client prices are never accepted.
  const ids = [...new Set(body.items.map((i) => i.itemId))];
  const dbItems = await MenuItem.find({ _id: { $in: ids }, restaurantId, isAvailable: true }).lean();
  const byId = new Map(dbItems.map((i) => [String(i._id), i]));
  if (byId.size !== ids.length) throw new HttpError(400, 'ITEM_UNAVAILABLE', 'Some items are no longer available');

  const lines = body.items.map((i) => {
    const m = byId.get(i.itemId);
    return { itemId: m._id, name: m.name, unitPrice: m.price, qty: i.qty, note: i.note || '' };
  });
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  const taxTotal = Math.round((subtotal * req.restaurant.taxPct) / 100);

  const { orderSeq } = await Restaurant.findByIdAndUpdate(restaurantId, { $inc: { orderSeq: 1 } }, { new: true, projection: { orderSeq: 1 } }).lean();

  try {
    const order = await Order.create({
      restaurantId, orderNumber: orderSeq, tableId: req.table._id, tableNumber: req.table.number,
      items: lines, subtotal, taxTotal, total: subtotal + taxTotal, notes: body.notes || '',
      idempotencyKey: key, history: [{ from: null, to: 'PENDING', by: 'customer' }],
    });
    res.status(201).json({ data: order });
  } catch (e) {
    if (e.code === 11000 && key) {
      const existing = await Order.findOne({ restaurantId, idempotencyKey: key }).lean();
      if (existing) return res.status(200).json({ data: existing });
    }
    throw e;
  }
}));

router.get('/orders', ah(async (req, res) => {
  const since = new Date(Date.now() - 12 * 3600e3);
  const orders = await Order.find({ restaurantId: req.restaurant._id, tableId: req.table._id, createdAt: { $gte: since } })
    .sort({ createdAt: -1 }).limit(20).select('-history -idempotencyKey').lean();
  res.json({ data: orders });
}));

// Customers may cancel only while the kitchen has not accepted the order.
router.post('/orders/:id/cancel', ah(async (req, res) => {
  const o = await Order.findOneAndUpdate(
    { _id: req.params.id, restaurantId: req.restaurant._id, tableId: req.table._id, status: 'PENDING', paymentStatus: 'UNPAID' },
    { $set: { status: 'CANCELLED' }, $push: { history: { from: 'PENDING', to: 'CANCELLED', by: 'customer' } } },
    { new: true },
  );
  if (!o) throw new HttpError(409, 'CANNOT_CANCEL', 'This order can no longer be cancelled');
  await pay.expireOpenCheckouts(o._id, req.restaurant._id); // close any open Stripe page for it
  res.json({ data: o });
}));

// ---------- Online payment (Stripe Checkout) ----------
// The amount always comes from the stored order, never from the client.
router.post('/orders/:id/pay', ah(async (req, res) => {
  if (!pay.enabled().stripe) throw new HttpError(503, 'PROVIDER_DISABLED', 'Online payment is not available');
  const order = await Order.findOne({ _id: req.params.id, restaurantId: req.restaurant._id, tableId: req.table._id });
  if (!order) throw new HttpError(404, 'NOT_FOUND', 'Order not found');
  if (order.status === 'CANCELLED') throw new HttpError(409, 'CANCELLED', 'This order was cancelled');
  if (order.paymentStatus === 'PAID') throw new HttpError(409, 'ALREADY_PAID', 'This order is already paid');
  if (!(order.total > 0)) throw new HttpError(400, 'NOTHING_TO_PAY', 'There is nothing to pay for this order');

  const payment = await Payment.create({
    restaurantId: order.restaurantId, orderId: order._id,
    amount: order.total, currency: req.restaurant.currency.toUpperCase(),
  });
  res.status(201).json({ data: await pay.createCheckout(req, order, payment, req.restaurant) });
}));

// Called when the customer lands back from Stripe. The session id only says which payment to check;
// the server asks Stripe itself whether it was paid.
router.post('/payments/verify', ah(async (req, res) => {
  if (!pay.enabled().stripe) throw new HttpError(503, 'PROVIDER_DISABLED', 'Online payment is not available');
  const { sessionId } = parse(z.object({ sessionId: z.string().regex(/^cs_[A-Za-z0-9_]{10,200}$/) }), req.body);
  const payment = await Payment.findOne({ provider: 'STRIPE', providerOrderId: sessionId, restaurantId: req.restaurant._id });
  if (!payment || !(await Order.exists({ _id: payment.orderId, tableId: req.table._id }))) throw new HttpError(404, 'NOT_FOUND', 'Payment not found');
  res.json({ data: await pay.verifyCheckout(payment) });
}));

module.exports = router;
