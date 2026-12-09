// Order state machine: allowed transitions and which staff roles may trigger each target status.
const NEXT = {
  PENDING: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['SERVED'],
  SERVED: ['PAID'],
};

const ROLE_TARGETS = {
  KITCHEN: ['ACCEPTED', 'PREPARING', 'READY'],
  WAITER: ['SERVED', 'PAID'],
  MANAGER: ['ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'PAID', 'CANCELLED'],
  OWNER: ['ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'PAID', 'CANCELLED'],
};

module.exports = { NEXT, ROLE_TARGETS };
