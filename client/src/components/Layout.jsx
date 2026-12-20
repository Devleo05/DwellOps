import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="layout">
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/requests" className="brand">
            DwellOps
          </NavLink>

          <nav className="nav-links">
            <NavLink to="/requests" end>
              Requests
            </NavLink>
            {user?.role === 'tenant' && (
              <NavLink to="/requests/new">New Request</NavLink>
            )}
            {user?.role === 'manager' && (
              <NavLink to="/dashboard">Dashboard</NavLink>
            )}
          </nav>

          <div className="user-bar">
            <span className="user-pill">
              {user?.name} <span className="role-tag">{user?.role}</span>
            </span>
            <button type="button" className="btn btn-secondary" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        <Outlet />
      </main>
    </div>
  );
}
