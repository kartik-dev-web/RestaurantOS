// Sample data for `npm run seed`: a small restaurant with staff, a menu, tables and orders in every state,
// so every screen has something to show.
const { Restaurant, User, Category, MenuItem, Table, Order } = require('./models');

// Photos live in client/public/images/menu (credits in CREDITS.md there) and are served by the front end.
const photo = (slug) => `/images/menu/${slug}.jpg`;

// name, price (paise), dietary, photo, description
const MENU = {
  Starters: [
    ['Paneer Tikka', 24900, 'VEG', 'paneer-tikka', 'Smoky tandoor-grilled cottage cheese'],
    ['Crispy Corn', 19900, 'VEG', 'crispy-corn', 'Fried sweet corn tossed with pepper and lime'],
    ['Chicken 65', 27900, 'NON_VEG', 'chicken-65', 'Spicy fried chicken with curry leaves'],
  ],
  Mains: [
    ['Butter Chicken', 36900, 'NON_VEG', 'butter-chicken', 'Tandoori chicken in a creamy tomato gravy'],
    ['Dal Makhani', 29900, 'VEG', 'dal-makhani', 'Black lentils slow-cooked overnight with butter'],
    ['Veg Biryani', 28900, 'VEG', 'veg-biryani', 'Fragrant basmati rice with seasonal vegetables'],
  ],
  Drinks: [
    ['Masala Chai', 7900, 'VEG', 'masala-chai', 'Spiced milk tea'],
    ['Fresh Lime Soda', 9900, 'VEG', 'lime-soda', 'Sweet, salty or mixed'],
  ],
  Desserts: [
    ['Gulab Jamun', 12900, 'VEG', 'gulab-jamun', 'Warm milk dumplings in rose syrup'],
  ],
};

const STAFF = [['OWNER', 'Olivia Owner'], ['MANAGER', 'Manny Manager'], ['WAITER', 'Wade Waiter'], ['KITCHEN', 'Kira Kitchen']];

// table, status, minutes ago, paid via, [[item, qty]...], note. Table 6 is left free for a new order.
const SAMPLE_ORDERS = [
  [5, 'PAID', 190, 'CASH', [['Butter Chicken', 1], ['Masala Chai', 2]]],
  [2, 'PAID', 120, 'STRIPE', [['Veg Biryani', 2], ['Fresh Lime Soda', 2]]],
  [3, 'SERVED', 45, null, [['Paneer Tikka', 1], ['Dal Makhani', 1], ['Gulab Jamun', 1]]],
  [1, 'READY', 12, null, [['Chicken 65', 1], ['Fresh Lime Soda', 1]]],
  [4, 'PREPARING', 8, null, [['Butter Chicken', 2], ['Dal Makhani', 1]], 'Less spicy please'],
  [5, 'PENDING', 2, null, [['Crispy Corn', 1], ['Masala Chai', 1]]],
];

const STEPS = ['PENDING', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'PAID'];
const ACTORS = ['customer', 'Kira Kitchen', 'Kira Kitchen', 'Kira Kitchen', 'Wade Waiter', 'Wade Waiter'];

function sampleOrders(restaurantId, taxPct, tables, items) {
  const item = new Map(items.map((i) => [i.name, i]));
  const table = new Map(tables.map((t) => [t.number, t]));
  const now = Date.now();
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);

  return SAMPLE_ORDERS.map(([tableNo, status, minutesAgo, paidVia, lines, notes], i) => {
    // Keep every sample order inside "today" so the dashboard has numbers even right after midnight.
    const created = Math.min(now, Math.max(now - minutesAgo * 60000, dayStart.getTime() + 1000));
    const orderItems = lines.map(([name, qty]) => ({ itemId: item.get(name)._id, name, unitPrice: item.get(name).price, qty, note: '' }));
    const subtotal = orderItems.reduce((s, l) => s + l.unitPrice * l.qty, 0);
    const taxTotal = Math.round((subtotal * taxPct) / 100);
    return {
      restaurantId, orderNumber: i + 1, tableId: table.get(tableNo)._id, tableNumber: tableNo,
      items: orderItems, subtotal, taxTotal, total: subtotal + taxTotal, notes: notes || '',
      status, createdAt: new Date(created),
      ...(paidVia ? { paymentStatus: 'PAID', paymentMethod: paidVia, paidAt: new Date(Math.min(now, created + 25 * 60000)) } : {}),
      history: STEPS.slice(0, STEPS.indexOf(status) + 1).map((to, k) => ({
        from: k ? STEPS[k - 1] : null, to, by: ACTORS[k], at: new Date(Math.min(now, created + k * 3 * 60000)),
      })),
    };
  });
}

/** Creates a restaurant with staff, menu, tables and sample orders. Returns the created pieces. */
async function createSampleRestaurant({ name, slug, emailFor, passwordHash }) {
  const restaurant = await Restaurant.create({ name, slug, currency: 'INR', taxPct: 5, orderSeq: SAMPLE_ORDERS.length });
  const restaurantId = restaurant._id;

  const [users, categories, tables] = await Promise.all([
    User.insertMany(STAFF.map(([role, staffName]) => ({ restaurantId, name: staffName, email: emailFor(role), role, passwordHash }))),
    Category.insertMany(Object.keys(MENU).map((categoryName, sort) => ({ restaurantId, name: categoryName, sort }))),
    Table.insertMany(Array.from({ length: 6 }, (_, i) => ({ restaurantId, number: i + 1, capacity: i % 2 ? 2 : 4 }))),
  ]);
  const categoryId = new Map(categories.map((c) => [c.name, c._id]));
  const items = await MenuItem.insertMany(Object.entries(MENU).flatMap(([category, list]) => list.map(([itemName, price, dietary, photoSlug, description]) => ({
    restaurantId, categoryId: categoryId.get(category), name: itemName, price, dietary, description, image: photo(photoSlug),
  }))));
  await Order.insertMany(sampleOrders(restaurantId, restaurant.taxPct, tables, items));
  return { restaurant, users, tables };
}

module.exports = { createSampleRestaurant };
