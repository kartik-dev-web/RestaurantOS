const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { User, Category, MenuItem, Table, Order, ORDER_STATUS } = require('../models');
const { ah, parse, auth, signTable, HttpError } = require('../middleware');
const { NEXT, ROLE_TARGETS } = require('../orderFlow');
const pay = require('../payments');

const MGR = ['OWNER', 'MANAGER'];
const rid = (req) => req.user.restaurantId;

// ---------- Categories ----------
const catSchema = z.object({ name: z.string().trim().min(1).max(60), sort: z.number().int().min(0).max(1000).optional() });

router.get('/categories', auth(...MGR), ah(async (req, res) => {
  res.json({ data: await Category.find({ restaurantId: rid(req) }).sort({ sort: 1, name: 1 }).lean() });
}));
router.post('/categories', auth(...MGR), ah(async (req, res) => {
  const b = parse(catSchema, req.body);
  res.status(201).json({ data: await Category.create({ ...b, restaurantId: rid(req) }) });
}));
router.patch('/categories/:id', auth(...MGR), ah(async (req, res) => {
  const b = parse(catSchema.partial(), req.body);
  const doc = await Category.findOneAndUpdate({ _id: req.params.id, restaurantId: rid(req) }, b, { new: true });
  if (!doc) throw new HttpError(404, 'NOT_FOUND', 'Category not found');
  res.json({ data: doc });
}));
router.delete('/categories/:id', auth(...MGR), ah(async (req, res) => {
  if (await MenuItem.exists({ restaurantId: rid(req), categoryId: req.params.id }))
    throw new HttpError(409, 'IN_USE', 'Move or delete the items in this category first');
  await Category.deleteOne({ _id: req.params.id, restaurantId: rid(req) });
  res.json({ data: { ok: true } });
}));

// ---------- Menu items ----------
const itemSchema = z.object({
  categoryId: z.string().length(24),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).optional(),
  // an http(s) URL, or one of the photos bundled with the app (e.g. the sample menu's /images/menu/...)
  image: z.string().trim().max(500).refine((v) => v === '' || /^\/images\/(?!.*\.\.)[\w./-]+$/.test(v) || (/^https?:\/\/\S+$/.test(v) && z.string().url().safeParse(v).success), 'Image must be an http(s) URL').optional(),
  price: z.number().int().min(0).max(100000000), // minor units
  dietary: z.enum(['VEG', 'VEGAN', 'NON_VEG']).optional(),
  isAvailable: z.boolean().optional(),
});

router.get('/items', auth(...MGR), ah(async (req, res) => {
  res.json({ data: await MenuItem.find({ restaurantId: rid(req) }).sort({ name: 1 }).lean() });
}));
router.post('/items', auth(...MGR), ah(async (req, res) => {
  const b = parse(itemSchema, req.body);
  if (!(await Category.exists({ _id: b.categoryId, restaurantId: rid(req) }))) throw new HttpError(400, 'BAD_CATEGORY', 'Unknown category');
  res.status(201).json({ data: await MenuItem.create({ ...b, restaurantId: rid(req) }) });
}));
router.patch('/items/:id', auth(...MGR), ah(async (req, res) => {
  const b = parse(itemSchema.partial(), req.body);
  if (b.categoryId && !(await Category.exists({ _id: b.categoryId, restaurantId: rid(req) }))) throw new HttpError(400, 'BAD_CATEGORY', 'Unknown category');
  const doc = await MenuItem.findOneAndUpdate({ _id: req.params.id, restaurantId: rid(req) }, b, { new: true });
  if (!doc) throw new HttpError(404, 'NOT_FOUND', 'Item not found');
  res.json({ data: doc });
}));
router.delete('/items/:id', auth(...MGR), ah(async (req, res) => {
  await MenuItem.deleteOne({ _id: req.params.id, restaurantId: rid(req) });
  res.json({ data: { ok: true } });
}));

// ---------- Tables + QR ----------
const withToken = (t) => ({ ...(t.toObject ? t.toObject() : t), qrToken: signTable(t) });

router.get('/tables', auth(...MGR), ah(async (req, res) => {
  const tables = await Table.find({ restaurantId: rid(req) }).sort({ number: 1 }).lean();
  res.json({ data: tables.map(withToken) });
}));
router.post('/tables', auth(...MGR), ah(async (req, res) => {
  const b = parse(z.object({
    number: z.number().int().min(1).max(9999),
    label: z.string().trim().max(40).optional(),
    capacity: z.number().int().min(1).max(50).optional(),
  }), req.body);
  res.status(201).json({ data: withToken(await Table.create({ ...b, restaurantId: rid(req) })) });
}));
router.post('/tables/:id/regenerate-qr', auth(...MGR), ah(async (req, res) => {
  const t = await Table.findOneAndUpdate({ _id: req.params.id, restaurantId: rid(req) }, { $inc: { qrVersion: 1 } }, { new: true });
  if (!t) throw new HttpError(404, 'NOT_FOUND', 'Table not found');
  res.json({ data: withToken(t) });
}));
router.delete('/tables/:id', auth(...MGR), ah(async (req, res) => {
  await Table.deleteOne({ _id: req.params.id, restaurantId: rid(req) });
  res.json({ data: { ok: true } });
}));

// ---------- Staff ----------
router.get('/staff', auth(...MGR), ah(async (req, res) => {
  res.json({ data: await User.find({ restaurantId: rid(req) }).sort({ createdAt: 1 }).lean() });
}));
router.post('/staff', auth('OWNER'), ah(async (req, res) => {
  const b = parse(z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(120),
    password: z.string().min(8).max(100),
    role: z.enum(['MANAGER', 'WAITER', 'KITCHEN']),
  }), req.body);
  if (await User.exists({ email: b.email.toLowerCase() })) throw new HttpError(409, 'EMAIL_TAKEN', 'Email already registered');
  const u = await User.create({ restaurantId: rid(req), name: b.name, email: b.email, role: b.role, passwordHash: await bcrypt.hash(b.password, 10) });
  res.status(201).json({ data: { _id: u._id, name: u.name, email: u.email, role: u.role, isActive: u.isActive } });
}));
router.patch('/staff/:id', auth('OWNER'), ah(async (req, res) => {
  const b = parse(z.object({ isActive: z.boolean() }), req.body);
  if (req.params.id === req.user.id) throw new HttpError(400, 'SELF', 'You cannot deactivate yourself');
  const u = await User.findOneAndUpdate({ _id: req.params.id, restaurantId: rid(req), role: { $ne: 'OWNER' } }, b, { new: true });
  if (!u) throw new HttpError(404, 'NOT_FOUND', 'Staff member not found');
  res.json({ data: u });
}));

// ---------- Orders (all staff; targets gated per role) ----------
router.get('/orders', auth(), ah(async (req, res) => {
  const q = parse(z.object({ status: z.string().optional(), limit: z.coerce.number().int().min(1).max(200).default(100) }), req.query);
  const filter = { restaurantId: rid(req) };
  if (q.status) {
    const list = q.status.split(',').filter((s) => ORDER_STATUS.includes(s));
    filter.status = { $in: list };
  } else {
    filter.status = { $nin: ['PAID', 'CANCELLED'] };
  }
  res.json({ data: await Order.find(filter).sort({ createdAt: 1 }).limit(q.limit).lean() });
}));

router.patch('/orders/:id/status', auth(), ah(async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(ORDER_STATUS) }), req.body);
  if (!(ROLE_TARGETS[req.user.role] || []).includes(status)) throw new HttpError(403, 'FORBIDDEN', 'Your role cannot set this status');
  const current = await Order.findOne({ _id: req.params.id, restaurantId: rid(req) }).lean();
  if (!current) throw new HttpError(404, 'NOT_FOUND', 'Order not found');
  if (!(NEXT[current.status] || []).includes(status)) throw new HttpError(409, 'BAD_TRANSITION', `Cannot go from ${current.status} to ${status}`);
  if (status === 'CANCELLED' && current.paymentStatus === 'PAID') throw new HttpError(409, 'PAID', 'Order is already paid online; refund it in the Stripe dashboard first');

  const set = { status };
  const history = [{ from: current.status, to: status, by: req.user.name }];
  if (status === 'SERVED' && current.paymentStatus === 'PAID') {
    // Already paid online: serving completes the order.
    set.status = 'PAID';
    history.push({ from: 'SERVED', to: 'PAID', by: 'online payment' });
  }
  if (status === 'PAID' && current.paymentStatus !== 'PAID') {
    Object.assign(set, { paymentStatus: 'PAID', paymentMethod: 'CASH', paidAt: new Date() }); // staff took cash/card at the table
  }
  // Compare-and-set on the previous status so duplicate/racing updates are no-ops.
  const updated = await Order.findOneAndUpdate(
    { _id: current._id, restaurantId: rid(req), status: current.status },
    { $set: set, $push: { history: { $each: history } } },
    { new: true },
  );
  if (!updated) throw new HttpError(409, 'CONFLICT', 'Order was updated by someone else, refresh');
  if (status === 'CANCELLED') await pay.expireOpenCheckouts(updated._id, rid(req)); // close any open Stripe pages
  res.json({ data: updated });
}));

// ---------- Analytics ----------
router.get('/analytics/overview', auth(...MGR), ah(async (req, res) => {
  const restaurantId = rid(req);
  const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
  const since30 = new Date(Date.now() - 30 * 864e5);
  const [today, active, top] = await Promise.all([
    Order.aggregate([
      { $match: { restaurantId, createdAt: { $gte: startOfDay }, status: { $ne: 'CANCELLED' } } },
      { $group: { _id: null, orders: { $sum: 1 }, revenue: { $sum: { $cond: [{ $eq: ['$status', 'PAID'] }, '$total', 0] } } } },
    ]),
    Order.countDocuments({ restaurantId, status: { $in: ['PENDING', 'ACCEPTED', 'PREPARING', 'READY'] } }),
    Order.aggregate([
      { $match: { restaurantId, createdAt: { $gte: since30 }, status: { $ne: 'CANCELLED' } } },
      { $unwind: '$items' },
      { $group: { _id: '$items.name', qty: { $sum: '$items.qty' } } },
      { $sort: { qty: -1 } }, { $limit: 5 },
    ]),
  ]);
  res.json({ data: { ordersToday: today[0]?.orders || 0, revenueToday: today[0]?.revenue || 0, activeOrders: active, topItems: top.map((t) => ({ name: t._id, qty: t.qty })) } });
}));

module.exports = router;
