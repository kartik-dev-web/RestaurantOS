const express = require('express');
const helmet = require('helmet');
const { connect } = require('./db');
const { errorHandler, rawBody } = require('./middleware');
const { limits } = require('./rateLimit');

const app = express();
app.disable('x-powered-by');
app.use(helmet());

app.get('/api/health', (req, res) => res.json({ data: { ok: true, time: new Date().toISOString() } }));

// Connect lazily per request (cached across warm invocations).
app.use('/api', (req, res, next) => connect().then(() => next(), next));

// Webhooks need the raw body for signature checks, so they go before express.json().
app.use('/api/webhooks', rawBody, require('./routes/webhooks'));

app.use(express.json({ limit: '100kb' }));

// Rate limits: only the endpoints that are open to the world or that write. Polling GETs are not counted.
const writesOnly = (mw) => (req, res, next) => (req.method === 'GET' ? next() : mw(req, res, next));
app.use('/api/auth/login', limits.login);
app.use('/api/auth/register-restaurant', limits.register);
app.use('/api/admin', writesOnly(limits.staffWrites));
app.use('/api/public', writesOnly(limits.guestIp), writesOnly(limits.guestTable));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/public', require('./routes/public'));
app.use('/api', (req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } }));

app.use(errorHandler);

module.exports = app;
