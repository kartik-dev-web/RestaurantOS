import { useEffect, useRef, useState } from 'react';
import { api, money, useFetch } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Icon, Skeleton } from '../ui.jsx';

// Mirrors server/orderFlow.js (the server is the source of truth).
const NEXT = { PENDING: 'ACCEPTED', ACCEPTED: 'PREPARING', PREPARING: 'READY', READY: 'SERVED', SERVED: 'PAID' };
const LABEL = { ACCEPTED: 'Accept', PREPARING: 'Start preparing', READY: 'Mark ready', SERVED: 'Mark served', PAID: 'Mark paid (cash/card at table)' };
const ROLE_TARGETS = {
  KITCHEN: ['ACCEPTED', 'PREPARING', 'READY'],
  WAITER: ['SERVED', 'PAID'],
  MANAGER: ['ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'PAID', 'CANCELLED'],
  OWNER: ['ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'PAID', 'CANCELLED'],
};
const COLUMNS = ['PENDING', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED'];
const LANE = {
  PENDING: ['butter', 'bell'], ACCEPTED: ['sky', 'check'], PREPARING: ['peach', 'flame'], READY: ['mint', 'bag'], SERVED: ['lilac', 'sparkle'],
};
const BTN = { ACCEPTED: '', PREPARING: 'sun', READY: 'mint', SERVED: 'mint', PAID: 'dark' };

const minutes = (d) => Math.floor((Date.now() - new Date(d)) / 60000);
const ago = (d) => { const m = minutes(d); return m < 1 ? 'just now' : `${m} min ago`; };

export default function OrdersBoard() {
  const { session } = useAuth();
  const { token } = session;
  const role = session.user.role;
  const cur = session.restaurant.currency;
  const [err, setErr] = useState('');
  const orders = useFetch(() => api('/admin/orders', { token }), { every: 5000 });
  const seen = useRef(null);

  const list = orders.data || [];
  useEffect(() => { if (orders.data) seen.current = new Set(orders.data.map((o) => o._id)); }, [orders.data]);

  const move = async (o, status) => {
    setErr('');
    try { await api(`/admin/orders/${o._id}/status`, { method: 'PATCH', token, body: { status } }); } catch (e) { setErr(e.message); }
    orders.reload();
  };

  const cols = role === 'KITCHEN' ? COLUMNS.slice(0, 4) : COLUMNS;

  return (
    <>
      <div className="page-head">
        <div><h2>Orders</h2><p className="muted">Move each ticket along as the food comes together.</p></div>
        <span className="live"><i /> Auto-refreshes every 5s</span>
      </div>
      {err && <p className="error">{err}</p>}
      {orders.error && <p className="error">{orders.error.message}</p>}
      {!orders.data && !orders.error && <div className="board">{[0, 1, 2, 3].map((k) => <Skeleton key={k} h={220} r={20} />)}</div>}
      {orders.data && (
        <div className="board">
          {cols.map((st) => {
            const col = list.filter((o) => o.status === st);
            const [tone, icon] = LANE[st];
            return (
              <section key={st} className="col" style={{ '--lane': `var(--${tone})` }}>
                <h4><Icon name={icon} size={16} /> {st} <span className="badge">{col.length}</span></h4>
                {col.map((o) => {
                  const next = NEXT[o.status];
                  const canNext = next && ROLE_TARGETS[role].includes(next);
                  const m = minutes(o.createdAt);
                  const heat = ['PENDING', 'ACCEPTED', 'PREPARING'].includes(o.status) ? (m >= 15 ? 'hot' : m >= 7 ? 'warm' : '') : '';
                  const fresh = seen.current && !seen.current.has(o._id);
                  return (
                    <article key={o._id} className={`card ticket ${heat} ${fresh ? 'fresh' : ''}`}>
                      <header>
                        <span className="tbl"><small>Table</small><b>{o.tableNumber}</b></span>
                        <div className="meta"><b>#{o.orderNumber}</b><span className="age"><Icon name="clock" size={13} /> {ago(o.createdAt)}</span></div>
                      </header>
                      <ul>{o.items.map((i, k) => <li key={k}><span className="q">{i.qty}×</span><span>{i.name}{i.note && <em> — {i.note}</em>}</span></li>)}</ul>
                      {o.notes && <p className="note"><b>Note:</b> {o.notes}</p>}
                      {role !== 'KITCHEN' && (
                        <small className="pay-line">{money(o.total, cur)} · {o.paymentStatus === 'PAID' ? <b className="ok">Paid · {o.paymentMethod === 'STRIPE' ? 'online' : 'at table'}</b> : 'Unpaid'}</small>
                      )}
                      <div className="actions">
                        {canNext && <button className={`btn sm ${BTN[next]}`} onClick={() => move(o, next)}>{LABEL[next]}</button>}
                        {ROLE_TARGETS[role].includes('CANCELLED') && NEXT[o.status] && ['PENDING', 'ACCEPTED', 'PREPARING'].includes(o.status) &&
                          <button className="btn ghost danger sm" onClick={() => window.confirm('Cancel this order?') && move(o, 'CANCELLED')}>Cancel</button>}
                      </div>
                    </article>
                  );
                })}
                {col.length === 0 && <p className="lane-empty">Nothing here</p>}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
