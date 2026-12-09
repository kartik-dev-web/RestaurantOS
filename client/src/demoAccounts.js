// Optional ready-made logins for the sample restaurant created by `npm run seed`. The login page shows them only
// when VITE_DEMO_PASSWORD (the seed password) is set at build time; leave it unset to hide the panel.
export const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD || '';
export const DEMO_ACCOUNTS = [['Owner', 'owner@demo.test'], ['Manager', 'manager@demo.test'], ['Waiter', 'waiter@demo.test'], ['Kitchen', 'kitchen@demo.test']];
