import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Landing from './pages/Landing.jsx';
import { Login, Register } from './pages/AuthPages.jsx';
import StaffLayout from './pages/StaffLayout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import MenuAdmin from './pages/MenuAdmin.jsx';
import TablesAdmin from './pages/TablesAdmin.jsx';
import StaffAdmin from './pages/StaffAdmin.jsx';
import OrdersBoard from './pages/OrdersBoard.jsx';
import Customer from './pages/Customer.jsx';

function Protected({ roles, children }) {
  const { session, ready } = useAuth();
  if (!ready) return <p className="state muted">Loading…</p>;
  if (!session) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(session.user.role)) return <Navigate to="/app" replace />;
  return children;
}

const homeFor = (role) => (role === 'KITCHEN' || role === 'WAITER' ? '/app/orders' : '/app');

export default function App() {
  const { session } = useAuth();
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={session ? <Navigate to={homeFor(session.user.role)} replace /> : <Login />} />
      <Route path="/register" element={session ? <Navigate to="/app" replace /> : <Register />} />
      <Route path="/r/:slug/t/:token" element={<Customer />} />
      <Route path="/app" element={<Protected><StaffLayout /></Protected>}>
        <Route index element={session && ['KITCHEN', 'WAITER'].includes(session.user.role) ? <Navigate to="orders" replace /> : <Protected roles={['OWNER', 'MANAGER']}><Dashboard /></Protected>} />
        <Route path="orders" element={<OrdersBoard />} />
        <Route path="menu" element={<Protected roles={['OWNER', 'MANAGER']}><MenuAdmin /></Protected>} />
        <Route path="tables" element={<Protected roles={['OWNER', 'MANAGER']}><TablesAdmin /></Protected>} />
        <Route path="staff" element={<Protected roles={['OWNER']}><StaffAdmin /></Protected>} />
      </Route>
      <Route path="*" element={<main className="state"><span className="big-emoji">🍽️</span><h2>Page not found</h2><p className="muted">That table seems to be empty.</p><a className="btn" href="/">Back to the menu</a></main>} />
    </Routes>
  );
}
