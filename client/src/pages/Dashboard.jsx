import { Link } from 'react-router-dom';
import { api, money, useFetch } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Icon, Skeleton, useCountUp } from '../ui.jsx';

const BAR = ['var(--tomato)', 'var(--saffron)', 'var(--mint)', 'var(--sky)', 'var(--lilac)'];

export default function Dashboard() {
  const { session } = useAuth();
  const { data, error } = useFetch(() => api('/admin/analytics/overview', { token: session.token }), { every: 15000 });
  const cur = session.restaurant.currency;
  const orders = useCountUp(data?.ordersToday || 0);
  const active = useCountUp(data?.activeOrders || 0);
  const revenue = useCountUp(data?.revenueToday || 0, 1000);
  if (error) return <p className="error">{error.message}</p>;

  const h = new Date().getHours();
  const hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const max = Math.max(1, ...(data?.topItems || []).map((t) => t.qty));

  return (
    <>
      <div className="page-head">
        <div>
          <h2>{hello}, {session.user.name.split(' ')[0]}</h2>
          <p className="muted">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} · {session.restaurant.name}</p>
        </div>
        <span className="live"><i /> Live · refreshes every 15s</span>
      </div>

      <h3 className="sr-only">Today</h3>
      {!data ? (
        <div className="stats">{[0, 1, 2].map((k) => <Skeleton key={k} h={140} r={22} />)}</div>
      ) : (
        <div className="stats">
          <div className="card stat" style={{ '--c': 'var(--butter)' }}><span className="s-icon"><Icon name="bag" size={22} /></span><span>Orders today</span><b>{orders}</b></div>
          <div className="card stat" style={{ '--c': 'var(--peach)' }}><span className="s-icon"><Icon name="flame" size={22} /></span><span>Active orders</span><b>{active}</b></div>
          <div className="card stat" style={{ '--c': 'var(--mint)' }}><span className="s-icon"><Icon name="trend" size={22} /></span><span>Paid revenue</span><b>{money(revenue, cur)}</b></div>
        </div>
      )}

      <div className="dash-grid">
        <section className="card">
          <h3>Best sellers <small className="muted">last 30 days</small></h3>
          {!data ? <Skeleton h={120} /> : data.topItems.length === 0 ? (
            <div className="empty"><span className="big-emoji">🍽️</span><p>No orders yet. Add tables, print the QR codes and place a test order.</p></div>
          ) : (
            <ol className="rank">
              {data.topItems.map((t, k) => (
                <li key={t.name}>
                  <span className="pos">{k + 1}</span>
                  <div className="grow"><div className="row between tight"><b>{t.name}</b><span>{t.qty} sold</span></div>
                    <div className="track"><i style={{ width: `${(t.qty / max) * 100}%`, background: BAR[k % BAR.length] }} /></div></div>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="card quick">
          <h3>Jump to</h3>
          <Link to="/app/orders" className="q-link" style={{ '--c': 'var(--butter)' }}><Icon name="orders" size={20} /> Kitchen board <Icon name="arrow" size={16} /></Link>
          <Link to="/app/menu" className="q-link" style={{ '--c': 'var(--sky)' }}><Icon name="menu" size={20} /> Edit the menu <Icon name="arrow" size={16} /></Link>
          <Link to="/app/tables" className="q-link" style={{ '--c': 'var(--mint)' }}><Icon name="tables" size={20} /> Print QR codes <Icon name="arrow" size={16} /></Link>
        </section>
      </div>
    </>
  );
}
