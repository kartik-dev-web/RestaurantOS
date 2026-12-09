import { useState } from 'react';
import { api, money, useFetch } from '../api.js';
import { useAuth } from '../auth.jsx';
import { DietMark, Icon } from '../ui.jsx';

const EMPTY = { name: '', description: '', price: '', categoryId: '', dietary: 'VEG', image: '' };
const TONES = ['var(--butter)', 'var(--sky)', 'var(--mint)', 'var(--blush)', 'var(--lilac)', 'var(--peach)'];

export default function MenuAdmin() {
  const { session } = useAuth();
  const token = session.token;
  const cur = session.restaurant.currency;
  const cats = useFetch(() => api('/admin/categories', { token }));
  const items = useFetch(() => api('/admin/items', { token }));
  const [catName, setCatName] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [err, setErr] = useState('');

  const run = async (fn) => {
    setErr('');
    try { await fn(); await Promise.all([cats.reload(), items.reload()]); } catch (e) { setErr(e.message); }
  };

  const addCat = () => run(async () => {
    await api('/admin/categories', { method: 'POST', token, body: { name: catName, sort: (cats.data?.length || 0) } });
    setCatName('');
  });

  const save = () => run(async () => {
    const body = {
      name: form.name, description: form.description, dietary: form.dietary,
      categoryId: form.categoryId || cats.data?.[0]?._id,
      price: Math.round(parseFloat(form.price) * 100),
      image: form.image,
    };
    if (!Number.isFinite(body.price)) throw new Error('Enter a valid price');
    if (editing) await api(`/admin/items/${editing}`, { method: 'PATCH', token, body });
    else await api('/admin/items', { method: 'POST', token, body });
    setForm(EMPTY); setEditing(null);
  });

  const edit = (i) => {
    setEditing(i._id);
    setForm({ name: i.name, description: i.description, price: (i.price / 100).toString(), categoryId: i.categoryId, dietary: i.dietary, image: i.image || '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <div className="page-head"><div><h2>Menu</h2><p className="muted">Changes show up on guests' phones straight away.</p></div></div>
      {err && <p className="error">{err}</p>}

      <div className="split">
        <div>
          <div className="card">
            <h3>Categories</h3>
            <div className="row">
              {(cats.data || []).map((c, k) => (
                <span key={c._id} className="chip" style={{ '--c': TONES[k % TONES.length] }}>{c.name}
                  <button title="Delete" aria-label={`Delete ${c.name}`} onClick={() => run(() => api(`/admin/categories/${c._id}`, { method: 'DELETE', token }))}><Icon name="x" size={13} strokeWidth={3} /></button>
                </span>
              ))}
            </div>
            <div className="row">
              <input placeholder="New category (e.g. Starters)" value={catName} onChange={(e) => setCatName(e.target.value)} />
              <button className="btn sm" disabled={!catName.trim()} onClick={addCat}><Icon name="plus" size={15} strokeWidth={3} /> Add</button>
            </div>
          </div>

          <div className={`card form-card ${editing ? 'editing' : ''}`}>
            <h3>{editing ? 'Edit item' : 'Add item'}</h3>
            {(cats.data || []).length === 0 ? <p className="muted">Create a category first.</p> : (
              <div className="grid2">
                <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
                <label>Price ({cur})<input inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
                <label>Category
                  <select value={form.categoryId || cats.data[0]._id} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                    {cats.data.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                  </select>
                </label>
                <label>Type
                  <select value={form.dietary} onChange={(e) => setForm({ ...form, dietary: e.target.value })}>
                    <option value="VEG">Veg</option><option value="VEGAN">Vegan</option><option value="NON_VEG">Non-veg</option>
                  </select>
                </label>
                <label>Description<input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
                <label>Image URL (optional)<input value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} /></label>
              </div>
            )}
            <div className="row">
              <button className="btn" disabled={!form.name.trim() || !form.price} onClick={save}>{editing ? 'Save changes' : 'Add item'}</button>
              {editing && <button className="btn ghost" onClick={() => { setEditing(null); setForm(EMPTY); }}>Cancel</button>}
            </div>
          </div>
        </div>

        <div className="card item-list">
          <div className="row between tight"><h3>All items</h3><span className="badge">{items.data?.length || 0}</span></div>
          {(items.data || []).map((i) => (
            <div className={`item-row ${i.isAvailable ? '' : 'off'}`} key={i._id}>
              <span className="thumb">{i.image ? <img src={i.image} alt="" loading="lazy" /> : <Icon name="menu" size={20} />}</span>
              <div className="grow">
                <b><DietMark type={i.dietary} /> {i.name}</b>
                <small className="muted">{cats.data?.find((c) => c._id === i.categoryId)?.name} · {money(i.price, cur)}</small>
              </div>
              <label className="avail" title="Available to order">
                <input type="checkbox" className="switch" checked={i.isAvailable} onChange={(e) => run(() => api(`/admin/items/${i._id}`, { method: 'PATCH', token, body: { isAvailable: e.target.checked } }))} />
                <span className="sr-only">Available</span>
              </label>
              <button className="btn ghost sm icon-only" aria-label={`Edit ${i.name}`} onClick={() => edit(i)}><Icon name="edit" size={16} /></button>
              <button className="btn ghost danger sm icon-only" aria-label={`Delete ${i.name}`} onClick={() => window.confirm(`Delete ${i.name}?`) && run(() => api(`/admin/items/${i._id}`, { method: 'DELETE', token }))}><Icon name="trash" size={16} /></button>
            </div>
          ))}
          {items.data?.length === 0 && <div className="empty"><span className="big-emoji">📝</span><p>No items yet.</p></div>}
        </div>
      </div>
    </>
  );
}
