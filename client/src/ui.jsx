import { useEffect, useMemo, useRef, useState } from 'react';

/* A small hand-drawn icon set (24px grid, 2px stroke) so the app needs no icon library. */
const ICONS = {
  dashboard: <><rect x="3" y="3" width="7.5" height="9" rx="2" /><rect x="13.5" y="3" width="7.5" height="5" rx="2" /><rect x="13.5" y="11.5" width="7.5" height="9.5" rx="2" /><rect x="3" y="15.5" width="7.5" height="5.5" rx="2" /></>,
  orders: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9.5 8h5M9.5 12h5" /></>,
  menu: <><path d="M6.5 3v6.5M4 3v5a2.5 2.5 0 0 0 5 0V3M6.5 11V21" /><path d="M17.5 21V3c-2.6 1.3-4 4.2-4 7.5h4" /></>,
  tables: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><path d="M14 14h3v3h-3zM21 14v3M17.5 21H21M14 20.5V21" /></>,
  staff: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><circle cx="17.5" cy="9" r="2.5" /><path d="M18 14.2a5.5 5.5 0 0 1 3.5 5.8" /></>,
  logout: <><path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5" /><path d="M15 8l4 4-4 4M19 12H9" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  up: <path d="M6 15l6-6 6 6" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  flame: <path d="M12 3c.8 3.4 5 5 5 10a5 5 0 0 1-10 0c0-2 .9-3.4 2-4.4.3 1.2 1 2 2 2.4C11 8 11 5.4 12 3z" />,
  bell: <><path d="M6 17v-6a6 6 0 0 1 12 0v6l1.5 2h-15z" /><path d="M10 21.5a2 2 0 0 0 4 0" /></>,
  card: <><rect x="2.5" y="5" width="19" height="14" rx="3" /><path d="M2.5 10h19M6 15h4" /></>,
  sparkle: <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />,
  phone: <><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></>,
  external: <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  edit: <><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>,
  rotate: <path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6" />,
  printer: <><path d="M7 9V3h10v6M7 17H5a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-2" /><rect x="7" y="14" width="10" height="7" rx="1" /></>,
  chef: <><path d="M7 14v6h10v-6" /><path d="M7 14a4 4 0 0 1-1-7.9 4.5 4.5 0 0 1 8.5-1.4A4.2 4.2 0 0 1 17 14" /></>,
  trend: <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />,
  bag: <><path d="M5 8h14l-1 12H6z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></>,
  pulse: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  layers: <><path d="M12 3l9 5-9 5-9-5z" /><path d="M3 13l9 5 9-5" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  chevron: <path d="M9 6l6 6-6 6" />,
  menuBars: <path d="M4 7h16M4 12h16M4 17h16" />,
};

export function Icon({ name, size = 20, className = '', ...rest }) {
  return (
    <svg
      className={`icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false" {...rest}
    >
      {ICONS[name]}
    </svg>
  );
}

/** A serving dome (cloche) on a tomato tile. */
export function Logo({ size = 34 }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="RestaurantOS">
      <rect x="1.5" y="1.5" width="29" height="29" rx="9" fill="#ff5a36" stroke="#1b120d" strokeWidth="2.5" />
      <path d="M7 20.5a9 9 0 0 1 18 0z" fill="#fff" stroke="#1b120d" strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx="16" cy="9.6" r="1.9" fill="#1b120d" />
      <path d="M5.5 24h21" stroke="#1b120d" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

/** The green / red square-with-a-dot used on Indian menus. */
export function DietMark({ type }) {
  const veg = type !== 'NON_VEG';
  const label = type === 'VEGAN' ? 'Vegan' : veg ? 'Vegetarian' : 'Non-vegetarian';
  return <span className={`diet ${veg ? 'veg' : 'nonveg'}`} role="img" aria-label={label} title={label} />;
}

const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?';
export function Avatar({ name, tone = 'butter', size = 40 }) {
  return <span className="avatar" style={{ '--tone': `var(--${tone})`, width: size, height: size, fontSize: size * 0.38 }}>{initials(name)}</span>;
}

export const ROLE_TONE = { OWNER: 'butter', MANAGER: 'sky', WAITER: 'mint', KITCHEN: 'blush' };

export function Skeleton({ h = 16, w = '100%', r = 10, style }) {
  return <span className="skeleton" style={{ display: 'block', height: h, width: w, borderRadius: r, ...style }} />;
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts a number up to its target (and between updates), unless the visitor prefers reduced motion. */
export function useCountUp(target, ms = 800) {
  const [value, setValue] = useState(0);
  const last = useRef(0);
  useEffect(() => {
    const from = last.current;
    if (reducedMotion() || from === target) { last.current = target; setValue(target); return undefined; }
    let raf;
    const t0 = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / ms);
      const eased = 1 - (1 - p) ** 3;
      const v = Math.round(from + (target - from) * eased);
      last.current = v;
      setValue(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

const CONFETTI = ['#ff5a36', '#ffb400', '#a9ecc8', '#ffc4d8', '#a8d4ff', '#d9c8ff'];
/** One-shot burst; mount it with a fresh `key` to replay. */
export function Confetti({ count = 40 }) {
  const bits = useMemo(() => Array.from({ length: count }, (_, i) => {
    const round = Math.random() > 0.55;
    const s = 7 + Math.random() * 7;
    return {
      '--x': `${Math.round((Math.random() - 0.5) * 340)}px`,
      '--y': `${-Math.round(150 + Math.random() * 230)}px`,
      '--r': `${Math.round((Math.random() - 0.5) * 900)}deg`,
      background: CONFETTI[i % CONFETTI.length],
      width: s, height: round ? s : s * 0.45, borderRadius: round ? '50%' : 2,
      animationDelay: `${(Math.random() * 0.12).toFixed(2)}s`,
    };
  }), [count]);
  if (reducedMotion()) return null;
  return <div className="confetti" aria-hidden="true">{bits.map((style, i) => <i key={i} style={style} />)}</div>;
}
