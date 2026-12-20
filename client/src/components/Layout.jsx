import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import Icon from './Icon.jsx';
import ThemeToggle from './ThemeToggle.jsx';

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
            <span className="brand-mark">
              <Icon name="wrench" size={16} />
            </span>
            DwellOps
          </NavLink>

          <nav className="nav-links">
            <NavLink to="/requests" end>
              <Icon name="list" size={16} />
              Requests
            </NavLink>
            {user?.role === 'tenant' && (
              <NavLink to="/requests/new">
                <Icon name="plus" size={16} />
                New Request
              </NavLink>
            )}
            {user?.role === 'manager' && (
              <NavLink to="/dashboard">
                <Icon name="dashboard" size={16} />
                Dashboard
              </NavLink>
            )}
          </nav>

          <div className="user-bar">
            <span className="user-pill">
              {user?.name} <span className="role-tag">{user?.role}</span>
            </span>
            <ThemeToggle />
            <button
              type="button"
              className="button button-secondary"
              onClick={handleLogout}
            >
              <Icon name="logout" size={15} />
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
