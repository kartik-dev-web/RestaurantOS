import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api, money, useFetch } from '../api.js';
import { Confetti, DietMark, Icon, Logo, Skeleton } from '../ui.jsx';

const STATUS_TEXT = {
  PENDING: 'Waiting for the kitchen…', ACCEPTED: 'Accepted', PREPARING: 'Being prepared 👨‍🍳',
  READY: 'Ready — on its way!', SERVED: 'Served. Enjoy!', PAID: 'Paid. Thank you!', CANCELLED: 'Cancelled',
};
const STEPS = [['PENDING', 'Sent'], ['ACCEPTED', 'Accepted'], ['PREPARING', 'Cooking'], ['READY', 'Ready'], ['SERVED', 'Served']];
const TILES = ['#ffe3b3', '#ffd0c2', '#d9f2d0', '#d5e7ff', '#f2dcff', '#ffe9a8'];

function Tracker({ status }) {
  const at = status === 'PAID' ? STEPS.length : STEPS.findIndex(([s]) => s === status);
  return (
    <ol className="tracker" style={{ '--p': Math.max(0, Math.min(at, STEPS.length - 1)) / (STEPS.length - 1) }}>
      {STEPS.map(([s, label], i) => (
        <li key={s} className={i < at ? 'done' : i === at ? 'now' : ''}>
          <span>{i < at ? <Icon name="check" size={13} strokeWidth={3} /> : i + 1}</span>
          <small>{label}</small>
        </li>
      ))}
    </ol>
  );
}

function Stepper({ qty, onChange, label }) {
  if (!qty) {
    return <button className="add" onClick={() => onChange(1)} aria-label={`Add ${label}`}>Add</button>;
  }
  return (
    <div className="stepper">
      <button onClick={() => onChange(-1)} aria-label={`Remove one ${label}`}><Icon name="minus" size={16} strokeWidth={3} /></button>
      <span key={qty} className="bump">{qty}</span>
      <button onClick={() => onChange(1)} aria-label={`Add one more ${label}`}><Icon name="plus" size={16} strokeWidth={3} /></button>
    </div>
  );
}

export default function Customer() {
  const { token } = useParams();
  const session = useFetch(() => api('/public/session', { tableToken: token }));
  const menu = useFetch(() => api('/public/menu', { tableToken: token }));
  const orders = useFetch(() => api('/public/orders', { tableToken: token }), { every: 5000 });
  const [cart, setCart] = useState({});
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [toast, setToast] = useState('');
  const [orderErr, setOrderErr] = useState('');
  const idemKey = useRef(crypto.randomUUID());
  const [payingId, setPayingId] = useState(null);
  const [params, setParams] = useSearchParams();
  const checkedReturn = useRef(false);
  const [sheet, setSheet] = useState(false);
  const [vegOnly, setVegOnly] = useState(false);
  const [active, setActive] = useState('');
  const [burst, setBurst] = useState(0);
  const catBar = useRef(null);

  const flash = (msg, ms = 4000) => { setToast(msg); setTimeout(() => setToast(''), ms); };

  // Back from Stripe Checkout: the redirect proves nothing, so the server verifies the session with Stripe.
  useEffect(() => {
    const sid = params.get('session_id');
    if (!sid || checkedReturn.current) return;
    checkedReturn.current = true;
    api('/public/payments/verify', { method: 'POST', tableToken: token, body: { sessionId: sid } })
      .then((v) => flash(v.settled ? 'Payment received. Thank you!' : v.status === 'expired' ? 'That payment session expired. Please try again.' : 'Payment is processing…'))
      .catch((e) => setOrderErr(e.message))
      .finally(() => { setParams({}, { replace: true }); orders.reload(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cur = session.data?.restaurant.currency || 'INR';
  const byId = useMemo(() => new Map((menu.data?.items || []).map((i) => [i._id, i])), [menu.data]);
  const lines = Object.entries(cart).filter(([, q]) => q > 0);
  const total = lines.reduce((s, [id, q]) => s + (byId.get(id)?.price || 0) * q, 0);
  const count = lines.reduce((s, [, q]) => s + q, 0);
  const change = (id, d) => setCart((c) => ({ ...c, [id]: Math.max(0, Math.min(20, (c[id] || 0) + d)) }));

  useEffect(() => { if (!count) setSheet(false); }, [count]);

  // Highlight the category that is currently under the sticky bar.
  const catKey = (menu.data?.categories || []).map((c) => c._id).join();
  useEffect(() => {
    const secs = [...document.querySelectorAll('[data-cat]')];
    if (!secs.length || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((entries) => {
      const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (hit) setActive(hit.target.dataset.cat);
    }, { rootMargin: '-110px 0px -65% 0px' });
    secs.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [catKey, vegOnly]);
  useEffect(() => {
    const bar = catBar.current; const pill = bar?.querySelector('.on');
    if (bar && pill) bar.scrollTo({ left: pill.offsetLeft - bar.clientWidth / 2 + pill.clientWidth / 2, behavior: 'smooth' });
  }, [active]);

  if (session.error) {
    return (
      <main className="state">
        <span className="big-emoji">🤔</span>
        <h2>Oops</h2>
        <p className="error">{session.error.message}</p>
        <p className="muted">Please scan the QR code on your table again or ask a team member for help.</p>
      </main>
    );
  }
  if (!session.data || !menu.data) {
    return (
      <div className="guest" aria-busy="true">
        <div className="g-hero"><Skeleton h={30} w="40%" r={99} /><Skeleton h={54} w="75%" style={{ marginTop: 14 }} /></div>
        <div style={{ padding: '1.2rem' }}>{[0, 1, 2, 3].map((k) => <Skeleton key={k} h={104} r={18} style={{ marginBottom: 16 }} />)}</div>
      </div>
    );
  }

  const place = async () => {
    setBusy(true); setErr('');
    try {
      await api('/public/orders', {
        method: 'POST', tableToken: token, headers: { 'Idempotency-Key': idemKey.current },
        body: { items: lines.map(([itemId, qty]) => ({ itemId, qty })), notes: notes || undefined },
      });
      idemKey.current = crypto.randomUUID();
      setCart({}); setNotes(''); setSheet(false); setBurst((b) => b + 1); flash('Order sent to the kitchen!', 3000);
      orders.reload();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const payOnline = async (order) => {
    setPayingId(order._id); setOrderErr('');
    try {
      const r = await api(`/public/orders/${order._id}/pay`, { method: 'POST', tableToken: token });
      window.location.assign(r.url); // hosted Stripe Checkout
    } catch (e) { setOrderErr(e.message); setPayingId(null); }
  };
  const cancel = async (id) => {
    setOrderErr('');
    try { await api(`/public/orders/${id}/cancel`, { method: 'POST', tableToken: token }); } catch (e) { setOrderErr(e.message); }
    orders.reload();
  };
  const jump = (id) => {
    setActive(id);
    document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const visible = (i) => !vegOnly || i.dietary !== 'NON_VEG';
  const cats = menu.data.categories.map((c) => ({ ...c, items: menu.data.items.filter((i) => i.categoryId === c._id && visible(i)) })).filter((c) => c.items.length);
  const current = active || cats[0]?._id;

  return (
    <div className="guest">
      <header className="g-hero">
        <div className="g-hero-top">
          <Logo size={30} />
          <span className="g-table"><Icon name="tables" size={15} /> Table {session.data.table.number}</span>
        </div>
        <h1>{session.data.restaurant.name}</h1>
        <p>Order from your seat. We'll bring it over.</p>
      </header>

      <div className="g-bar">
        <div className="g-cats" ref={catBar}>
          {cats.map((c) => (
            <button key={c._id} className={c._id === current ? 'on' : ''} onClick={() => jump(c._id)}>{c.name}</button>
          ))}
        </div>
        <label className="veg-toggle">
          <input type="checkbox" className="switch" checked={vegOnly} onChange={(e) => setVegOnly(e.target.checked)} />
          <span>Veg</span>
        </label>
      </div>

      {(orders.data || []).length > 0 && (
        <section className="g-orders">
          <div className="row between tight"><h2>Your orders</h2><span className="live"><i /> Live</span></div>
          {orderErr && <p className="error">{orderErr}</p>}
          {orders.data.map((o) => (
            <article className={`g-order ${o.status}`} key={o._id}>
              <div className="row between tight">
                <b className="num">#{o.orderNumber}</b>
                <span className={`pill ${o.status}`}>{STATUS_TEXT[o.status]}</span>
              </div>
              {o.status !== 'CANCELLED' && <Tracker status={o.status} />}
              <p className="lines">{o.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}</p>
              <div className="row between tight">
                <b className="total">{money(o.total, cur)}</b>
                {o.paymentStatus === 'PAID'
                  ? <span className="pill PAID"><Icon name="check" size={13} strokeWidth={3} /> Paid</span>
                  : o.status === 'PENDING' && <button className="btn ghost danger sm" onClick={() => cancel(o._id)}>Cancel</button>}
              </div>
              {o.paymentStatus !== 'PAID' && o.status !== 'CANCELLED' && session.data.payments?.stripe && (
                <div className="pay">
                  <button className="btn sun block" disabled={payingId === o._id} onClick={() => payOnline(o)}>
                    <Icon name="card" size={18} /> {payingId === o._id ? 'Opening…' : 'Pay online (card)'}
                  </button>
                  <small className="muted">{session.data.payments.testMode ? 'Test mode: use card 4242 4242 4242 4242, no real money is charged' : 'or pay your server at the table'}</small>
                </div>
              )}
            </article>
          ))}
        </section>
      )}

      {cats.map((c) => (
        <section key={c._id} id={`cat-${c._id}`} data-cat={c._id} className="g-cat">
          <h2>{c.name} <small>{c.items.length}</small></h2>
          {c.items.map((i, k) => (
            <div className="g-item" key={i._id}>
              <div className="g-info">
                <b className="name"><DietMark type={i.dietary} /> {i.name}</b>
                {i.description && <p>{i.description}</p>}
                <span className="price">{money(i.price, cur)}</span>
              </div>
              <div className="g-media">
                <div className="g-pic" style={{ background: TILES[k % TILES.length] }}>
                  {i.image ? <img src={i.image} alt="" loading="lazy" /> : <Icon name="menu" size={34} />}
                </div>
                <Stepper qty={cart[i._id] || 0} onChange={(d) => change(i._id, d)} label={i.name} />
              </div>
            </div>
          ))}
        </section>
      ))}
      {menu.data.items.length === 0 && <div className="state"><span className="big-emoji">🍽️</span><p className="muted">The menu is empty right now.</p></div>}
      {menu.data.items.length > 0 && cats.length === 0 && <div className="state"><span className="big-emoji">🥦</span><p className="muted">No vegetarian dishes match.</p></div>}

      {toast && <div className="toast" role="status"><span className="tick"><Icon name="check" size={13} strokeWidth={3} /></span>{toast}</div>}
      {burst > 0 && <Confetti key={burst} />}

      {count > 0 && (
        <>
          {sheet && <div className="scrim" onClick={() => setSheet(false)} />}
          <div className="cart">
            {sheet && (
              <div className="cart-sheet">
                <h3>Your order</h3>
                {lines.map(([id, q]) => {
                  const it = byId.get(id);
                  return it && (
                    <div className="cart-line" key={id}>
                      <span className="grow"><DietMark type={it.dietary} /> {it.name}<small>{money(it.price * q, cur)}</small></span>
                      <Stepper qty={q} onChange={(d) => change(id, d)} label={it.name} />
                    </div>
                  );
                })}
                <textarea rows={2} placeholder="Notes for the kitchen (optional)" value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} />
              </div>
            )}
            {err && <small className="error cart-err">{err}</small>}
            <div className="cart-bar">
              <button className="cart-sum" onClick={() => setSheet((s) => !s)} aria-expanded={sheet}>
                <span className="cart-count" key={count}>{count}</span>
                <span className="cart-total"><b>{money(total, cur)}</b><small>+ tax · {sheet ? 'hide' : 'review'}</small></span>
              </button>
              <button className="btn" disabled={busy} onClick={place}>{busy ? 'Sending…' : <>Place order <Icon name="arrow" size={18} strokeWidth={2.6} /></>}</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
