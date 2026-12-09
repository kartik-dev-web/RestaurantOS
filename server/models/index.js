const mongoose = require('mongoose');
const { Schema } = mongoose;
const ObjectId = Schema.Types.ObjectId;
const opts = { timestamps: true };

// Money is always stored as integer minor units (paise / cents).

const Restaurant = mongoose.models.Restaurant || mongoose.model('Restaurant', new Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true },
  currency: { type: String, default: 'INR' },
  taxPct: { type: Number, default: 5, min: 0, max: 100 },
  orderSeq: { type: Number, default: 0 },
}, opts));

const ROLES = ['OWNER', 'MANAGER', 'WAITER', 'KITCHEN'];
const User = mongoose.models.User || mongoose.model('User', new Schema({
  restaurantId: { type: ObjectId, ref: 'Restaurant', required: true, index: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ROLES, required: true },
  isActive: { type: Boolean, default: true },
}, opts));

const Category = mongoose.models.Category || mongoose.model('Category', new Schema({
  restaurantId: { type: ObjectId, required: true },
  name: { type: String, required: true, trim: true },
  sort: { type: Number, default: 0 },
}, opts).index({ restaurantId: 1, sort: 1 }));

const MenuItem = mongoose.models.MenuItem || mongoose.model('MenuItem', new Schema({
  restaurantId: { type: ObjectId, required: true },
  categoryId: { type: ObjectId, ref: 'Category', required: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  image: { type: String, default: '' },
  price: { type: Number, required: true, min: 0 },
  dietary: { type: String, enum: ['VEG', 'VEGAN', 'NON_VEG'], default: 'VEG' },
  isAvailable: { type: Boolean, default: true },
}, opts).index({ restaurantId: 1, categoryId: 1, isAvailable: 1 }));

const Table = mongoose.models.Table || mongoose.model('Table', new Schema({
  restaurantId: { type: ObjectId, required: true },
  number: { type: Number, required: true },
  label: { type: String, default: '' },
  capacity: { type: Number, default: 4 },
  qrVersion: { type: Number, default: 1 }, // bump to revoke printed QR codes
}, opts).index({ restaurantId: 1, number: 1 }, { unique: true }));

const ORDER_STATUS = ['PENDING', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'PAID', 'CANCELLED'];
const Order = mongoose.models.Order || mongoose.model('Order', new Schema({
  restaurantId: { type: ObjectId, required: true },
  orderNumber: { type: Number, required: true },
  tableId: { type: ObjectId, ref: 'Table', required: true },
  tableNumber: { type: Number, required: true },
  items: [{
    _id: false,
    itemId: ObjectId,
    name: String,
    unitPrice: Number,
    qty: Number,
    note: String,
  }],
  subtotal: Number,
  taxTotal: Number,
  total: Number,
  notes: { type: String, default: '' },
  status: { type: String, enum: ORDER_STATUS, default: 'PENDING' },
  paymentStatus: { type: String, enum: ['UNPAID', 'PAID'], default: 'UNPAID' },
  paymentMethod: { type: String, enum: ['CASH', 'STRIPE'] },
  paidAt: Date,
  idempotencyKey: { type: String },
  history: [{ _id: false, from: String, to: String, by: String, at: { type: Date, default: Date.now } }],
}, opts)
  .index({ restaurantId: 1, orderNumber: 1 }, { unique: true })
  .index({ restaurantId: 1, status: 1, createdAt: -1 })
  .index({ restaurantId: 1, tableId: 1, createdAt: -1 })
  .index({ restaurantId: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }));

// One row per Stripe Checkout attempt. SUCCEEDED is only ever set server-side
// (signed webhook, or by re-fetching the Checkout Session from Stripe), never from the browser.
const Payment = mongoose.models.Payment || mongoose.model('Payment', new Schema({
  restaurantId: { type: ObjectId, required: true },
  orderId: { type: ObjectId, ref: 'Order', required: true },
  provider: { type: String, enum: ['STRIPE'], default: 'STRIPE' },
  providerOrderId: String, // Stripe Checkout Session id (cs_...)
  providerPaymentId: String, // Stripe PaymentIntent id (pi_...)
  amount: { type: Number, required: true }, // minor units, copied from the order at creation
  currency: { type: String, required: true },
  status: { type: String, enum: ['CREATED', 'SUCCEEDED', 'FAILED'], default: 'CREATED' },
  failureReason: String,
  needsRefund: { type: Boolean, default: false }, // paid after the order was cancelled
  verifiedAt: Date,
}, opts)
  .index({ providerOrderId: 1 })
  .index({ providerPaymentId: 1 }, { unique: true, partialFilterExpression: { providerPaymentId: { $type: 'string' } } })
  .index({ restaurantId: 1, orderId: 1 }));

// Fixed-window counters for rate limiting (see rateLimit.js). Mongo's TTL index deletes old windows by itself.
const RateLimit = mongoose.models.RateLimit || mongoose.model('RateLimit', new Schema({
  key: { type: String, required: true, unique: true },
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
}).index({ expiresAt: 1 }, { expireAfterSeconds: 0 }));

module.exports = { Restaurant, User, Category, MenuItem, Table, Order, Payment, RateLimit, ROLES, ORDER_STATUS };
