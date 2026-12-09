import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../demoAccounts.js';
import { Logo } from '../ui.jsx';

function Shell({ title, headline, blurb, onSubmit, children, footer }) {
  return (
    <main className="auth">
      <aside className="auth-side">
        <Link to="/" className="brand"><Logo size={36} /><span>Restaurant<b>OS</b></span></Link>
        <div><h1>{headline}</h1><p>{blurb}</p></div>
      </aside>
      <div className="auth-main">
        <form className="card auth-card" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
          <h2>{title}</h2>
          {children}
        </form>
        <p className="muted">{footer}</p>
      </div>
    </main>
  );
}

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true); setErr('');
    try { await login(f.email, f.password); nav('/app'); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Shell title="Staff login" headline="Welcome back, chef." blurb="Pick up where the lunch rush left off." onSubmit={submit} footer={<>New here? <Link to="/register">Create a restaurant</Link></>}>
      <label>Email<input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="username" /></label>
      <label>Password<input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="current-password" /></label>
      {err && <p className="error">{err}</p>}
      <button className="btn" type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Sign in'}</button>
      {DEMO_PASSWORD && (
        <div className="demo-logins">
          <small>Demo logins (click one to fill the form)</small>
          {DEMO_ACCOUNTS.map(([role, email]) => (
            <button key={role} type="button" onClick={() => setF({ email, password: DEMO_PASSWORD })}>
              <b>{role}</b><span>{email}</span>
            </button>
          ))}
          <small>Password for all: <code>{DEMO_PASSWORD}</code></small>
        </div>
      )}
    </Shell>
  );
}

export function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ restaurantName: '', name: '', email: '', password: '', currency: 'INR' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async () => {
    setBusy(true); setErr('');
    try { await register(f); nav('/app'); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Shell title="Create your restaurant" headline="Open for business." blurb="Set up a menu, print your table QR codes and take the first order in minutes." onSubmit={submit} footer={<>Already registered? <Link to="/login">Log in</Link></>}>
      <label>Restaurant name<input value={f.restaurantName} onChange={set('restaurantName')} /></label>
      <label>Your name<input value={f.name} onChange={set('name')} /></label>
      <label>Email<input type="email" value={f.email} onChange={set('email')} autoComplete="username" /></label>
      <label>Password (min 8)<input type="password" value={f.password} onChange={set('password')} autoComplete="new-password" /></label>
      <label>Currency
        <select value={f.currency} onChange={set('currency')}>
          {['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD'].map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      {err && <p className="error">{err}</p>}
      <button className="btn" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
    </Shell>
  );
}
