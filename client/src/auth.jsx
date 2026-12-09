import { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, value) => (value ? localStorage.setItem(key, JSON.stringify(value)) : localStorage.removeItem(key));
localStorage.removeItem('ros_demo'); // leftover from the old one-click sandbox

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => read('ros_session'));
  const [ready, setReady] = useState(!session);
  const save = (s) => { setSession(s); write('ros_session', s); };

  // Validate the stored login once on load. Only a 401 logs out; a network blip keeps you signed in.
  useEffect(() => {
    if (!session) return;
    api('/auth/me', { token: session.token })
      .then(
        (fresh) => save({ ...fresh, token: session.token }),
        (e) => { if (e.status === 401) save(null); },
      )
      .finally(() => setReady(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async (email, password) => save(await api('/auth/login', { method: 'POST', body: { email, password } }));
  const register = async (body) => save(await api('/auth/register-restaurant', { method: 'POST', body }));
  const logout = () => save(null);

  return <Ctx.Provider value={{ session, ready, login, register, logout }}>{children}</Ctx.Provider>;
}
