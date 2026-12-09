import { useCallback, useEffect, useRef, useState } from 'react';

export async function api(path, { method = 'GET', body, token, tableToken, headers = {} } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(tableToken ? { 'x-table-token': tableToken } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* empty body */ }
  if (!res.ok) {
    const err = new Error(json?.error?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = json?.error?.code;
    throw err;
  }
  return json?.data;
}

export const money = (minor, currency = 'INR') =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency }).format((minor || 0) / 100);

/** Load data and optionally re-poll (the serverless stand-in for websockets). */
export function useFetch(fn, { every = 0, deps = [] } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const reload = useCallback(async () => {
    try {
      setData(await fnRef.current());
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    reload();
    if (!every) return undefined;
    const id = setInterval(() => { if (!document.hidden) reload(); }, every);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [every, reload, ...deps]);

  return { data, error, loading, reload, setData };
}
