const router = require('express').Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { z } = require('zod');
const { Restaurant, User } = require('../models');
const { ah, parse, auth, staffSession, HttpError } = require('../middleware');

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const slugify = (s) =>
  s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'restaurant';

router.post('/register-restaurant', ah(async (req, res) => {
  const b = parse(z.object({
    restaurantName: z.string().trim().min(2).max(80),
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(120),
    password: z.string().min(8).max(100),
    currency: z.string().length(3).default('INR'),
  }), req.body);

  if (await User.exists({ email: b.email.toLowerCase() })) throw new HttpError(409, 'EMAIL_TAKEN', 'Email already registered');

  const restaurant = await Restaurant.create({
    name: b.restaurantName,
    slug: `${slugify(b.restaurantName)}-${crypto.randomBytes(3).toString('hex')}`,
    currency: b.currency.toUpperCase(),
  });
  try {
    const user = await User.create({
      restaurantId: restaurant._id, name: b.name, email: b.email,
      passwordHash: await bcrypt.hash(b.password, 10), role: 'OWNER',
    });
    res.status(201).json({ data: staffSession(user, restaurant) });
  } catch (e) {
    await Restaurant.deleteOne({ _id: restaurant._id });
    throw e;
  }
}));

router.post('/login', ah(async (req, res) => {
  const b = parse(z.object({ email: z.string().trim().email(), password: z.string().min(1).max(100) }), req.body);
  const user = await User.findOne({ email: b.email.toLowerCase() }).select('+passwordHash');
  const ok = await bcrypt.compare(b.password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok || !user.isActive) throw new HttpError(401, 'BAD_CREDENTIALS', 'Wrong email or password');
  const restaurant = await Restaurant.findById(user.restaurantId);
  res.json({ data: staffSession(user, restaurant) });
}));

router.get('/me', auth(), ah(async (req, res) => {
  const user = await User.findById(req.user.id);
  const restaurant = await Restaurant.findById(req.user.restaurantId);
  res.json({ data: staffSession(user, restaurant) });
}));

module.exports = router;
