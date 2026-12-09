// Creates a permanent sample restaurant with known logins (handy for local development).
// Usage: npm run seed   (needs MONGODB_URI in .env). Run it once against a deployment to give visitors the demo logins (see README).
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { connect } = require('./db');
const { Restaurant } = require('./models');
const { createSampleRestaurant } = require('./sample');

(async () => {
  await connect();
  if (await Restaurant.exists({ slug: 'demo-bistro' })) {
    console.log('Demo Bistro already exists, nothing to do.');
    return;
  }
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 8) {
    console.error('Set SEED_PASSWORD (at least 8 characters) in .env first. It becomes the password of the demo logins.');
    process.exitCode = 1;
    return;
  }
  await createSampleRestaurant({
    name: 'Demo Bistro',
    slug: 'demo-bistro',
    passwordHash: await bcrypt.hash(password, 10),
    emailFor: (role) => `${role.toLowerCase()}@demo.test`,
  });
  console.log('Seeded Demo Bistro. Logins: owner@ / manager@ / waiter@ / kitchen@ demo.test (password = SEED_PASSWORD).');
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => mongoose.disconnect());
