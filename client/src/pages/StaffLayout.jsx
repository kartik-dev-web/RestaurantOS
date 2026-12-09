import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Avatar, Icon, Logo, ROLE_TONE } from '../ui.jsx';

const LINKS = [
  { to: '/app', label: 'Dashboard', icon: 'dashboard', end: true, roles: ['OWNER', 'MANAGER'] },
  { to: '/app/orders', label: 'Orders', icon: 'orders', roles: ['OWNER', 'MANAGER', 'WAITER', 'KITCHEN'] },
  { to: '/app/menu', label: 'Menu', icon: 'menu', roles: ['OWNER', 'MANAGER'] },
  { to: '/app/tables', label: 'Tables & QR', short: 'Tables', icon: 'tables', roles: ['OWNER', 'MANAGER'] },
  { to: '/app/staff', label: 'Staff', icon: 'staff', roles: ['OWNER'] },
];
const ROLE_LABEL = { OWNER: 'Owner', MANAGER: 'Manager', WAITER: 'Waiter', KITCHEN: 'Kitchen' };
const homeFor = (role) => (role === 'KITCHEN' || role === 'WAITER' ? '/app/orders' : '/app');

export default function StaffLayout() {
  const { session, logout } = useAuth();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [pathname]);

  const links = LINKS.filter((l) => l.roles.includes(session.user.role));
  const exit = () => { logout(); nav('/login'); };
  const tone = ROLE_TONE[session.user.role];

  const account = (
    <>
      <div className="who">
        <Avatar name={session.user.name} tone={tone} size={40} />
        <span className="grow"><b>{session.user.name}</b><small>{session.user.role}</small></span>
        <button className="btn ghost sm" onClick={exit}><Icon name="logout" size={15} /> Log out</button>
      </div>
    </>
  );

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link className="side-brand" to={homeFor(session.user.role)}><Logo size={36} /><span>{session.restaurant.name}</span></Link>
        <nav aria-label="Main">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end}><Icon name={l.icon} size={19} />{l.label}</NavLink>
          ))}
        </nav>
        {account}
      </aside>

      <header className="topbar">
        <Link className="side-brand" to={homeFor(session.user.role)}><Logo size={30} /><span>{session.restaurant.name}</span></Link>
        <button className="role-chip" onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen}>
          <Avatar name={session.user.name} tone={tone} size={28} /> {ROLE_LABEL[session.user.role]} <Icon name="chevron" size={14} className={menuOpen ? 'open' : ''} />
        </button>
        {menuOpen && <div className="sheet-menu">{account}</div>}
      </header>

      <main className="content"><div className="page" key={pathname}><Outlet /></div></main>

      <nav className="tabbar" aria-label="Main">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end}><Icon name={l.icon} size={22} /><span>{l.short || l.label}</span></NavLink>
        ))}
      </nav>
    </div>
  );
}
