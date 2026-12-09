const isProd = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;

function need(name) {
  const v = process.env[name];
  if (!v && isProd) throw new Error(`Missing required env var ${name}`);
  return v;
}

module.exports = {
  isProd,
  get MONGODB_URI() {
    return process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/restaurantos';
  },
  get JWT_SECRET() {
    return need('JWT_SECRET') || 'dev-only-jwt-secret';
  },
  get QR_SECRET() {
    return need('QR_SECRET') || 'dev-only-qr-secret';
  },
};
