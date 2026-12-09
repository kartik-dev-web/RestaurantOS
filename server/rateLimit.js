// Rate limiting that works on serverless: counters live in MongoDB (one tiny upsert per limited request), so every
// function instance sees the same numbers. Fixed windows; old windows are removed by a TTL index. If the counter
// can't be reached the request is let through, so a database hiccup never locks everyone out.
const crypto = require('crypto');
const { HttpError } = require('./middleware');
const { RateLimit } = require('./models');

/** The caller's IP. Forwarding headers are only trusted on Vercel, where the platform sets them itself. */
function clientIp(req) {
  if (process.env.VERCEL) {
    const h = req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0];
    if (h && h.trim()) return h.trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

const short = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 16);

/**
 * limit({ name, max, windowMs, by })
 *   name      bucket name, so different rules never share a counter
 *   max       requests allowed per window
 *   by(req)   what to count per; defaults to the caller's IP (values are hashed before they are stored)
 */
function limit({ name, max, windowMs, by = clientIp }) {
  return async (req, res, next) => {
    if (process.env.RATE_LIMIT === 'off') return next();
    try {
      const now = Date.now();
      const start = Math.floor(now / windowMs) * windowMs;
      const doc = await RateLimit.findOneAndUpdate(
        { key: `${name}:${short(by(req))}:${start}` },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(start + windowMs + 60_000) } },
        { upsert: true, new: true },
      );
      if (doc.count > max) {
        const wait = Math.max(1, Math.ceil((start + windowMs - now) / 1000));
        res.set('Retry-After', String(wait));
        const when = wait > 90 ? `${Math.ceil(wait / 60)} minutes` : `${wait} seconds`;
        return next(new HttpError(429, 'RATE_LIMITED', `Too many requests. Please try again in ${when}.`));
      }
    } catch (e) {
      console.warn('rate limit check skipped:', e.message);
    }
    return next();
  };
}

const MIN = 60_000;
const limits = {
  login: limit({ name: 'login', max: 20, windowMs: 15 * MIN }),
  register: limit({ name: 'register', max: 5, windowMs: 60 * MIN }),
  // Guests in one restaurant often share a public IP, so count per table first and per IP as a looser backstop.
  guestTable: limit({ name: 'guest-table', max: 30, windowMs: 10 * MIN, by: (req) => `${clientIp(req)}|${req.headers['x-table-token'] || ''}` }),
  guestIp: limit({ name: 'guest-ip', max: 300, windowMs: 10 * MIN }),
  staffWrites: limit({ name: 'staff-writes', max: 150, windowMs: MIN }),
};

module.exports = { limit, limits, clientIp };
