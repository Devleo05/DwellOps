import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import { useAuth } from '../hooks/useAuth.jsx';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'tenant',
  });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => ({ ...prev, [key]: '' }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const inline = {};
    if (form.name.trim().length < 2) {
      inline.name = 'Name must be at least 2 characters.';
    }
    if (!form.email.includes('@')) {
      inline.email = 'Enter a valid email address.';
    }
    if (form.password.length < 8) {
      inline.password = 'Password must be at least 8 characters.';
    }
    if (Object.keys(inline).length > 0) {
      setFieldErrors(inline);
      return;
    }

    setSubmitting(true);
    try {
      const user = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
      });
      navigate(user.role === 'manager' ? '/dashboard' : '/requests', {
        replace: true,
      });
    } catch (err) {
      setError(err.message || 'Registration failed');
      if (err.details?.length) {
        const mapped = {};
        for (const item of err.details) {
          mapped[item.field] = item.message;
        }
        setFieldErrors(mapped);
      }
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
        <h1>Create Account</h1>
        <p className="muted">Join DwellOps as a tenant or building manager.</p>

        {error && (
          <div className="alert alert-error">
            <Icon name="alert" size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="stack" noValidate>
          <label className="field">
            <span>Full Name</span>
            <input
              type="text"
              value={form.name}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder="Alex Morgan"
              required
            />
            {fieldErrors.name && (
              <span className="field-error">{fieldErrors.name}</span>
            )}
          </label>

          <label className="field">
            <span>Email</span>
            <input
              type="email"
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              placeholder="alex@example.com"
              required
            />
            {fieldErrors.email && (
              <span className="field-error">{fieldErrors.email}</span>
            )}
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={form.password}
              onChange={(e) => updateField('password', e.target.value)}
              placeholder="Minimum 8 characters"
              required
            />
            {fieldErrors.password && (
              <span className="field-error">{fieldErrors.password}</span>
            )}
          </label>

          <label className="field">
            <span>Role</span>
            <select
              value={form.role}
              onChange={(e) => updateField('role', e.target.value)}
            >
              <option value="tenant">Tenant</option>
              <option value="manager">Manager</option>
            </select>
          </label>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <p className="muted small auth-footer">
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
