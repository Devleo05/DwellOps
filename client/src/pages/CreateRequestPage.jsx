import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  createRequestApi,
  findSimilarRequestsApi,
} from '../api/requests.js';
import Icon from '../components/Icon.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { useDebounce } from '../hooks/useDebounce.js';

const CATEGORIES = ['plumbing', 'electrical', 'hvac', 'appliance', 'other'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

export default function CreateRequestPage() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'plumbing',
    priority: 'medium',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const debouncedTitle = useDebounce(form.title.trim(), 350);
  const [similar, setSimilar] = useState([]);
  const [searchingSimilar, setSearchingSimilar] = useState(false);

  useEffect(() => {
    if (debouncedTitle.length < 3) {
      setSimilar([]);
      return;
    }

    let active = true;
    setSearchingSimilar(true);

    findSimilarRequestsApi(debouncedTitle)
      .then((data) => {
        if (active) {
          setSimilar(data.requests || []);
        }
      })
      .catch(() => {
        if (active) {
          setSimilar([]);
        }
      })
      .finally(() => {
        if (active) {
          setSearchingSimilar(false);
        }
      });

    return () => {
      active = false;
    };
  }, [debouncedTitle]);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => ({ ...prev, [key]: '' }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const inline = {};
    if (form.title.trim().length < 5 || form.title.trim().length > 100) {
      inline.title = 'Title must be between 5 and 100 characters.';
    }
    if (
      form.description.trim().length < 10 ||
      form.description.trim().length > 1000
    ) {
      inline.description =
        'Description must be between 10 and 1000 characters.';
    }
    if (Object.keys(inline).length > 0) {
      setFieldErrors(inline);
      return;
    }

    setSubmitting(true);
    try {
      const data = await createRequestApi({
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        priority: form.priority,
      });
      navigate(`/requests/${data.request._id}`);
    } catch (err) {
      setError(err.message || 'Could not create request');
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
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>New Maintenance Request</h1>
          <p className="muted">
            Describe the issue clearly so building staff can triage it quickly.
          </p>
        </div>
        <Link to="/requests" className="button button-secondary">
          <Icon name="arrow-left" size={15} />
          Back to Requests
        </Link>
      </div>

      <div className="split-grid">
        <form onSubmit={handleSubmit} className="panel stack" noValidate>
          {error && (
            <div className="alert alert-error">
              <Icon name="alert" size={16} />
              <span>{error}</span>
            </div>
          )}

          <label className="field">
            <span>Title (5–100 chars)</span>
            <input
              type="text"
              value={form.title}
              onChange={(e) => updateField('title', e.target.value)}
              placeholder="e.g., Leak in corridor B near elevator"
              required
            />
            {fieldErrors.title && (
              <span className="field-error">{fieldErrors.title}</span>
            )}
          </label>

          <label className="field">
            <span>Description (10–1000 chars)</span>
            <textarea
              rows={5}
              value={form.description}
              onChange={(e) => updateField('description', e.target.value)}
              placeholder="Share location, severity, and when you first noticed it..."
              required
            />
            {fieldErrors.description && (
              <span className="field-error">{fieldErrors.description}</span>
            )}
          </label>

          <div className="two-col">
            <label className="field">
              <span>Category</span>
              <select
                value={form.category}
                onChange={(e) => updateField('category', e.target.value)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Priority</span>
              <select
                value={form.priority}
                onChange={(e) => updateField('priority', e.target.value)}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Submitting...' : 'Submit Request'}
          </button>
        </form>

        <aside className="panel similar-panel stack">
          <h3 className="inline-icon-heading">
            <Icon name="alert" size={17} />
            Similar Open Requests
          </h3>
          <p className="muted small">
            Checks open building issues while you type to avoid duplicates.
          </p>

          {debouncedTitle.length < 3 ? (
            <p className="muted small">
              Type at least 3 characters in the title to check for similar open
              requests.
            </p>
          ) : searchingSimilar ? (
            <p className="muted small">Searching open requests...</p>
          ) : similar.length === 0 ? (
            <p className="muted small">No similar open requests found.</p>
          ) : (
            <div className="stack">
              <div className="alert alert-warn small">
                Someone may have already reported this:
              </div>
              <ul className="similar-list">
                {similar.map((item) => (
                  <li key={item._id} className="similar-item">
                    <span>{item.title}</span>
                    <StatusBadge status={item.status} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
