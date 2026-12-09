import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { DietMark, Icon, Logo } from '../ui.jsx';

const STEPS = [
  ['A guest orders', 'Scan the QR code on a table, add a few dishes and place an order. No app and no login.', 'phone', 'var(--butter)'],
  ['The kitchen cooks', 'The order lands on the kitchen board. Move it from Pending to Ready as the food comes together.', 'chef', 'var(--sky)'],
  ['Everyone stays in sync', "The guest's screen updates by itself, the waiter serves the order, and the owner's dashboard counts the sale.", 'pulse', 'var(--mint)'],
];

// Each dish floods the hero in one colour; the big word sits behind a giant emoji "plate".
const DISHES = [
  { name: 'Butter Chicken', word: 'Butter', emoji: '🍛', c: '#ffe28a', bits: ['🍅', '🌶️', '🧈', '🌿'] },
  { name: 'Masala Chai', word: 'Chai', emoji: '☕', c: '#ffc4d8', bits: ['🌿', '🥛', '🍂', '✨'] },
  { name: 'Veg Biryani', word: 'Biryani', emoji: '🍚', c: '#a9ecc8', bits: ['🥕', '🌶️', '🌿', '🧅'] },
  { name: 'Gulab Jamun', word: 'Jamun', emoji: '🍮', c: '#d9c8ff', bits: ['🌹', '🍯', '✨', '🥜'] },
];

const MARQUEE = ['QR table ordering', 'Live kitchen board', 'Role-based access', 'Stripe Checkout (test mode)', 'Multi-tenant data', 'Idempotent orders', 'Signed, revocable QR codes', 'Vercel-ready serverless API'];
const STACK = [['MongoDB Atlas', 'var(--mint)'], ['Express', 'var(--butter)'], ['React + Vite', 'var(--sky)'], ['Node.js', 'var(--lilac)'], ['Stripe Checkout', 'var(--blush)'], ['Vercel', 'var(--peach)']];
const BOARD = [['Pending', 'var(--butter)'], ['Accepted', 'var(--sky)'], ['Preparing', 'var(--peach)'], ['Ready', 'var(--mint)']];

function MiniBoard() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = setInterval(() => { if (!document.hidden) setStep((s) => (s + 1) % BOARD.length); }, 1900);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="mini-board" aria-hidden="true">
      <div className="mb-grid">
        {BOARD.map(([label, c], i) => (
          <div className="mb-col" key={label} style={{ '--c': c }}>
            <span className="mb-head">{label}</span>
            <span className="mb-slot" />
            {i === 0 && <span className="mb-ticket ghost">#13 · T2</span>}
            {i === 2 && <span className="mb-ticket ghost">#11 · T5</span>}
            {i === 3 && <span className="mb-ticket ghost">#10 · T1</span>}
          </div>
        ))}
        <span className="mb-ticket live" style={{ '--i': step, background: BOARD[step][1] }}>#12 · Table 4<small>2 items</small></span>
      </div>
    </div>
  );
}

function PhoneMock() {
  const items = [['Chicken 65', 'NON_VEG', '₹279', '🍗', '#ffe3b3'], ['Crispy Corn', 'VEG', '₹199', '🌽', '#d9f2d0'], ['Paneer Tikka', 'VEG', '₹249', '🍢', '#ffd0c2']];
  return (
    <div className="phone" aria-hidden="true">
      <div className="phone-notch" />
      <div className="phone-screen">
        <div className="pm-hero"><b>Demo Bistro</b><span>Table 6</span></div>
        <div className="pm-cats"><i className="on">Starters</i><i>Mains</i><i>Drinks</i></div>
        {items.map(([n, d, p, e, bg], k) => (
          <div className="pm-item" key={n}>
            <div><b><DietMark type={d} /> {n}</b><em>{p}</em></div>
            <span className="pm-pic" style={{ background: bg }}>{e}{k === 1 ? <u className="on">2</u> : <u>Add</u>}</span>
          </div>
        ))}
        <div className="pm-cart"><span><b>2</b> ₹478</span><span>Place order →</span></div>
      </div>
    </div>
  );
}

export default function Landing() {
  const [cur, setCur] = useState(0);
  const [prev, setPrev] = useState(0);
  const touched = useRef(0);

  const go = (n, user) => {
    if (user) touched.current = Date.now();
    setCur((c) => { setPrev(c); return n; });
  };
  useEffect(() => {
    const id = setInterval(() => {
      if (document.hidden || Date.now() - touched.current < 6000) return;
      setCur((c) => { setPrev(c); return (c + 1) % DISHES.length; });
    }, 3400);
    return () => clearInterval(id);
  }, []);

  const dish = DISHES[cur];
  const cta = (
    <div className="cta-row">
      <Link className="btn big" to="/register">Create a restaurant <Icon name="arrow" size={18} strokeWidth={2.6} /></Link>
      <Link className="btn big ghost" to="/login">Staff login</Link>
    </div>
  );

  return (
    <main className="landing">
      <section className="l-hero" style={{ '--c': dish.c }}>
        <div className="hero-bg" style={{ background: DISHES[prev].c }} />
        <div className="hero-bg wipe" key={cur} style={{ background: dish.c }} />

        <header className="l-nav">
          <Link to="/" className="brand"><Logo size={36} /><span>Restaurant<b>OS</b></span></Link>
          <nav className="l-links" aria-label="Sections"><a href="#how">How it works</a><a href="#features">Features</a><a href="#stack">Stack</a></nav>
          <div className="l-actions">
            <Link className="l-login" to="/login">Staff login</Link>
            <Link className="btn sm" to="/register">Create a restaurant</Link>
          </div>
        </header>

        <div className="l-hero-grid">
          <div className="l-copy">
            <span className="live-badge"><i /> QR ordering · live kitchen board</span>
            <h1><span>Scan.</span> <span className="mark">Order.</span> <span>Enjoy.</span></h1>
            <p className="lede">QR table ordering with a live kitchen board, role-based staff tools and Stripe test-mode payments. A full-stack MERN project.</p>
            {cta}
            <p className="fine">Set up a menu, print your table QR codes and take the first order in minutes.</p>
          </div>

          <div className="l-stage" aria-hidden="true">
            <div className="giant" key={`w${cur}`}>{dish.word}</div>
            <div className="plate" key={`p${cur}`}>
              <span className="dish">{dish.emoji}</span>
              {dish.bits.map((b, k) => <span key={k} className={`bit b${k}`}>{b}</span>)}
            </div>
          </div>
        </div>

        <div className="dish-tabs" role="tablist" aria-label="Sample dishes">
          {DISHES.map((d, i) => (
            <button key={d.name} role="tab" aria-selected={i === cur} className={i === cur ? 'on' : ''} onClick={() => go(i, true)}>{d.name}</button>
          ))}
        </div>
      </section>

      <div className="marquee" aria-hidden="true">
        <div className="marquee-track">{[...MARQUEE, ...MARQUEE].map((t, i) => <span key={i}>{t}<i>✦</i></span>)}</div>
      </div>

      <section id="how" className="l-sec">
        <span className="sec-kicker">How it works</span>
        <h2 className="sec-title">From table to kitchen in three steps.</h2>
        <div className="steps">
          {STEPS.map(([title, text, icon, c], i) => (
            <div className="step" key={title} style={{ '--c': c }}>
              <span className="n">0{i + 1}</span>
              <span className="step-icon"><Icon name={icon} size={26} /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="features" className="l-sec">
        <span className="sec-kicker">Features</span>
        <h2 className="sec-title">Everything a floor needs, nothing it doesn't.</h2>
        <div className="bento">
          <article className="tile b-phone">
            <h3>QR table ordering</h3>
            <p>Guests scan, browse and order from their phone. No app, no login.</p>
            <div className="tile-art"><PhoneMock /></div>
          </article>
          <article className="tile b-board">
            <h3>Kitchen display</h3>
            <p>Orders flow Pending → Accepted → Preparing → Ready, with role-based controls.</p>
            <MiniBoard />
          </article>
          <article className="tile b-qr">
            <div className="qr-tent"><small>Table 7</small><QRCodeSVG value={typeof window === 'undefined' ? 'https://example.com' : window.location.origin} size={96} bgColor="transparent" /><small>Scan to order</small></div>
            <h3>Signed QR codes</h3>
            <p>Each table's code is signed and can be revoked when a printout goes missing.</p>
          </article>
          <article className="tile b-pay">
            <span className="tag">Test mode</span>
            <h3>Card payments</h3>
            <p>Stripe Checkout. An order is marked paid only after Stripe confirms it.</p>
            <code className="card-no">4242 4242 4242 4242</code>
          </article>
          <article className="tile b-roles">
            <h3>Four roles</h3>
            <p>Owner, manager, waiter and kitchen each see only what they need.</p>
            <div className="role-chips"><span className="pill role-OWNER">Owner</span><span className="pill role-MANAGER">Manager</span><span className="pill role-WAITER">Waiter</span><span className="pill role-KITCHEN">Kitchen</span></div>
          </article>
          <article className="tile b-stats">
            <h3>Menu &amp; analytics</h3>
            <p>Edit the menu live and see today's orders, revenue and best sellers.</p>
            <div className="bars" aria-hidden="true">{[88, 64, 47, 33].map((w, k) => <i key={k} style={{ width: `${w}%`, background: ['var(--tomato)', 'var(--saffron)', 'var(--mint)', 'var(--sky)'][k] }} />)}</div>
          </article>
          <article className="tile b-tenant">
            <Icon name="layers" size={30} />
            <div><h3>Every restaurant is its own tenant</h3><p>Each restaurant's menu, staff, tables and orders are isolated from everyone else's.</p></div>
          </article>
        </div>
      </section>

      <section id="stack" className="l-sec">
        <span className="sec-kicker">The stack</span>
        <h2 className="sec-title">MERN, deployed the Vercel way.</h2>
        <div className="stack">{STACK.map(([t, c]) => <span key={t} style={{ background: c }}>{t}</span>)}</div>
      </section>

      <section className="l-cta">
        <div className="cta-card">
          <div><h2>Ready to open the doors?</h2><p>Create your restaurant, add a menu and print the QR codes for your tables.</p></div>
          {cta}
        </div>
      </section>

      <footer className="landing-foot">Payments run in Stripe test mode, so no real money moves.</footer>
    </main>
  );
}
