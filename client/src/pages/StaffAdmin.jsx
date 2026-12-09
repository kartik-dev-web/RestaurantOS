import { useState } from 'react';
import { api, useFetch } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Avatar, Icon, ROLE_TONE } from '../ui.jsx';

export default function StaffAdmin() {
  const { session } = useAuth();
  const token = session.token;
  const staff = useFetch(() => api('/admin/staff', { token }));
  const [f, setF] = useState({ name: '', email: '', password: '', role: 'WAITER' });
  const [err, setErr] = useState('');
  const run = async (fn) => {
    setErr('');
    try { await fn(); await staff.reload(); } catch (e) { setErr(e.message); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <>
      <div className="page-head"><div><h2>Staff</h2><p className="muted">Who can sign in, and what they can do.</p></div></div>
      {err && <p className="error">{err}</p>}
      <div className="card">
        <h3>Add staff member</h3>
        <div className="grid2">
          <label>Name<input value={f.name} onChange={set('name')} /></label>
          <label>Email<input type="email" value={f.email} onChange={set('email')} /></label>
          <label>Temporary password (min 8)<input type="password" value={f.password} onChange={set('password')} autoComplete="new-password" /></label>
          <label>Role
            <select value={f.role} onChange={set('role')}>
              <option value="MANAGER">Manager</option><option value="WAITER">Waiter</option><option value="KITCHEN">Kitchen</option>
            </select>
          </label>
        </div>
        <button className="btn" onClick={() => run(async () => { await api('/admin/staff', { method: 'POST', token, body: f }); setF({ name: '', email: '', password: '', role: 'WAITER' }); })}><Icon name="plus" size={17} strokeWidth={3} /> Add</button>
      </div>
      <div className="card">
        <table className="staff-table">
          <thead><tr><th>Name</th><th>Role</th><th className="r">Active</th></tr></thead>
          <tbody>
            {(staff.data || []).map((s) => (
              <tr key={s._id}>
                <td><div className="person"><Avatar name={s.name} tone={ROLE_TONE[s.role]} size={38} /><span><b>{s.name}</b><small className="muted">{s.email}</small></span></div></td>
                <td><span className={`pill role-${s.role}`}>{s.role}</span></td>
                <td className="r">{s.role === 'OWNER' ? '—' : <input type="checkbox" className="switch" aria-label={`${s.name} active`} checked={s.isActive} onChange={(e) => run(() => api(`/admin/staff/${s._id}`, { method: 'PATCH', token, body: { isActive: e.target.checked } }))} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
