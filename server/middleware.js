const express = require('express');
const jwt = require('jsonwebtoken');
const { ZodError } = require('zod');
const config = require('./config');
const { User, Table, Restaurant } = require('./models');

class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Raw-body parser for webhook routes (signatures are computed over the exact bytes).
 * If the hosting platform already consumed the stream, carry on without a Buffer instead of failing:
 * the webhook route then falls back to asking Stripe directly.
 */
const rawParser = express.raw({ type: '*/*', limit: '1mb' });
const rawBody = (req, res, next) => rawParser(req, res, (err) => (err && err.type === 'stream.not.readable' ? next() : next(err)));

const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const parse = (schema, data) => schema.parse(data);

/** Staff auth. restaurantId always comes from the verified token + DB user, never from the client. */
const auth = (...roles) => ah(async (req, res, next) => {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) throw new HttpError(401, 'UNAUTHENTICATED', 'Login required');
  let payload;
  try {
    payload = jwt.verify(token, config.JWT_SECRET);
  } catch {
    throw new HttpError(401, 'UNAUTHENTICATED', 'Session expired');
  }
  const user = await User.findById(payload.uid).lean();
  if (!user || !user.isActive) throw new HttpError(401, 'UNAUTHENTICATED', 'Account disabled');
  if (roles.length && !roles.includes(user.role)) throw new HttpError(403, 'FORBIDDEN', 'Not allowed');
  req.user = { id: String(user._id), name: user.name, role: user.role, restaurantId: user.restaurantId };
  next();
});

/** Customer table session: signed QR token -> table + restaurant. */
const tableAuth = ah(async (req, res, next) => {
  const token = req.headers['x-table-token'];
  if (!token) throw new HttpError(401, 'NO_TABLE_TOKEN', 'Scan the table QR code');
  let p;
  try {
    p = jwt.verify(token, config.QR_SECRET);
  } catch {
    throw new HttpError(401, 'BAD_TABLE_TOKEN', 'Invalid QR code');
  }
  const table = await Table.findOne({ _id: p.tid, restaurantId: p.rid }).lean();
  if (!table || table.qrVersion !== p.v) throw new HttpError(401, 'BAD_TABLE_TOKEN', 'This QR code is no longer valid');
  const restaurant = await Restaurant.findById(p.rid).lean();
  if (!restaurant) throw new HttpError(401, 'BAD_TABLE_TOKEN', 'Invalid QR code');
  req.table = table;
  req.restaurant = restaurant;
  next();
});

const signStaff = (user, expiresIn = '12h') => jwt.sign({ uid: String(user._id) }, config.JWT_SECRET, { expiresIn });

/** What the client stores after logging in: a token plus who/where it is for. */
const staffSession = (user, restaurant, expiresIn) => ({
  token: signStaff(user, expiresIn),
  user: { id: user._id, name: user.name, email: user.email, role: user.role },
  restaurant: { id: restaurant._id, name: restaurant.name, slug: restaurant.slug, currency: restaurant.currency, taxPct: restaurant.taxPct },
});
const signTable = (table) =>
  jwt.sign({ rid: String(table.restaurantId), tid: String(table._id), v: table.qrVersion }, config.QR_SECRET);

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: { code: 'VALIDATION', message: 'Invalid input', details: err.flatten() } });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
  }
  if (err?.name === 'CastError') {
    return res.status(400).json({ error: { code: 'BAD_ID', message: 'Invalid id' } });
  }
  // Body-parser problems are the client's fault, not a server error.
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'BAD_JSON', message: 'Request body is not valid JSON' } });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'TOO_LARGE', message: 'Request body is too large' } });
  }
  if (err?.code === 11000) {
    return res.status(409).json({ error: { code: 'DUPLICATE', message: 'Already exists' } });
  }
  console.error(err);
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong' } });
}

module.exports = { HttpError, ah, rawBody, parse, auth, tableAuth, signStaff, staffSession, signTable, errorHandler };
