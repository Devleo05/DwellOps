import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import { useAuth } from '../hooks/useAuth.jsx';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await login({ email: email.trim(), password });
      navigate(user.role === 'manager' ? '/dashboard' : '/requests', {
        replace: true,
      });
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-theme-corner">
        <ThemeToggle />
      </div>
      <div className="panel auth-card">
        <div className="brand">
          <span className="brand-mark">
            <Icon name="wrench" size={16} />
          </span>
          DwellOps
        </div>
        <h1>Sign in</h1>
        <p className="muted">Manage residential building maintenance requests.</p>

        {error && (
          <div className="alert alert-error">
            <Icon name="alert" size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="stack" noValidate>
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alice@dwellops.dev"
              autoComplete="email"
              required
            />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
            />
          </label>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <p className="muted small auth-footer">
          No account yet? <Link to="/register">Create one</Link>
        </p>

        <div className="demo-box small">
          <strong>Seeded accounts</strong> (password: <code>password123</code>)
          <div>Tenant: <code>alice@dwellops.dev</code></div>
          <div>Manager: <code>priya@dwellops.dev</code></div>
        </div>
      </div>
    </div>
  );
}
