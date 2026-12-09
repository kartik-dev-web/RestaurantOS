const dns = require('node:dns');
const mongoose = require('mongoose');
const config = require('./config');

// Cache the connection across warm serverless invocations.
let cached = global.__mongoose;
if (!cached) cached = global.__mongoose = { conn: null, promise: null };

// Atlas's copy-paste connection string has no database name, which would silently use Mongo's default "test"
// database. Fall back to "restaurantos" in that case; a name written into the string always wins.
const hasDbName = (uri) => /^mongodb(?:\+srv)?:\/\/[^/]+\/[^?]+/.test(uri);

// Some Windows setups hand Node a dead local DNS server (127.0.0.1) while the system's own DNS works fine, so
// Atlas's SRV lookup fails with "querySrv ECONNREFUSED". Retry once with public DNS before giving up.
const isDnsServerProblem = (e) => e?.syscall === 'querySrv' && ['ECONNREFUSED', 'ETIMEOUT', 'ESERVFAIL', 'EREFUSED'].includes(e.code);

async function open(uri, options) {
  try {
    return await mongoose.connect(uri, options);
  } catch (e) {
    if (!isDnsServerProblem(e)) throw e;
    console.warn('Database DNS lookup failed with the default DNS servers; retrying with public DNS');
    dns.setServers(['1.1.1.1', '8.8.8.8']);
    return mongoose.connect(uri, options);
  }
}

async function connect() {
  if (cached.conn) return cached.conn;
  if (!cached.promise) {
    mongoose.set('strictQuery', true);
    const uri = config.MONGODB_URI;
    cached.promise = open(uri, { ...(hasDbName(uri) ? {} : { dbName: 'restaurantos' }), bufferCommands: false, maxPoolSize: 5, serverSelectionTimeoutMS: 8000 })
      .then((m) => m);
  }
  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    throw e;
  }
  return cached.conn;
}

module.exports = { connect };
