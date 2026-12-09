import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { api, useFetch } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Icon } from '../ui.jsx';

const TONES = ['var(--butter)', 'var(--sky)', 'var(--mint)', 'var(--blush)', 'var(--lilac)', 'var(--peach)'];

export default function TablesAdmin() {
  const { session } = useAuth();
  const token = session.token;
  const tables = useFetch(() => api('/admin/tables', { token }));
  const [num, setNum] = useState('');
  const [err, setErr] = useState('');

  const run = async (fn) => {
    setErr('');
    try { await fn(); await tables.reload(); } catch (e) { setErr(e.message); }
  };
  const url = (t) => `${window.location.origin}/r/${session.restaurant.slug}/t/${t.qrToken}`;
  const nextNumber = Math.max(0, ...(tables.data || []).map((t) => t.number)) + 1;

  return (
    <>
      <div className="page-head no-print">
        <div><h2>Tables &amp; QR codes</h2><p className="muted">Print these and stick one on each table.</p></div>
        <button className="btn ghost" onClick={() => window.print()}><Icon name="printer" size={18} /> Print all</button>
      </div>
      {err && <p className="error">{err}</p>}
      <div className="card no-print row add-table">
        <input inputMode="numeric" placeholder={`Table number (next: ${nextNumber})`} value={num} onChange={(e) => setNum(e.target.value.replace(/\D/g, ''))} />
        <button className="btn" onClick={() => run(async () => { await api('/admin/tables', { method: 'POST', token, body: { number: parseInt(num || nextNumber, 10) } }); setNum(''); })}><Icon name="plus" size={17} strokeWidth={3} /> Add table</button>
      </div>
      <div className="qr-grid">
        {(tables.data || []).map((t, k) => (
          <div className="card qr" key={t._id} style={{ '--c': TONES[k % TONES.length] }}>
            <div className="qr-top"><small>Table</small><b>{t.number}</b></div>
            <div className="qr-code"><QRCodeSVG value={url(t)} size={150} /></div>
            <small className="muted">Scan to order</small>
            <div className="row no-print">
              <a className="btn ghost sm" href={url(t)} target="_blank" rel="noreferrer">Open <Icon name="external" size={13} /></a>
              <button className="btn ghost sm" title="Invalidates the printed QR" onClick={() => window.confirm('Old printed QR codes for this table will stop working. Continue?') && run(() => api(`/admin/tables/${t._id}/regenerate-qr`, { method: 'POST', token }))}><Icon name="rotate" size={14} /> Reset QR</button>
              <button className="btn ghost danger sm icon-only" aria-label={`Delete table ${t.number}`} onClick={() => window.confirm(`Delete table ${t.number}?`) && run(() => api(`/admin/tables/${t._id}`, { method: 'DELETE', token }))}><Icon name="trash" size={15} /></button>
            </div>
          </div>
        ))}
      </div>
      {tables.data?.length === 0 && <div className="empty"><span className="big-emoji">🪑</span><p>No tables yet. Add one above.</p></div>}
    </>
  );
}
