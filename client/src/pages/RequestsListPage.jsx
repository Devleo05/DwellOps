import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listRequestsApi } from '../api/requests.js';
import Icon from '../components/Icon.jsx';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge.jsx';
import { useAuth } from '../hooks/useAuth.jsx';

const STATUSES = ['Open', 'In Progress', 'Resolved', 'Closed'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const CATEGORIES = ['plumbing', 'electrical', 'hvac', 'appliance', 'other'];

export default function RequestsListPage() {
  const { user } = useAuth();
  const [filters, setFilters] = useState({
    status: '',
    priority: '',
    category: '',
    page: 1,
  });
  const [requests, setRequests] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    listRequestsApi({ ...filters, limit: 10 })
      .then((data) => {
        if (active) {
          setRequests(data.requests || []);
          setPagination(
            data.pagination || { total: 0, page: 1, limit: 10, totalPages: 1 }
          );
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Failed to load requests');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [filters]);

  function updateFilter(key, value) {
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }));
  }

  function clearFilters() {
    setFilters({ status: '', priority: '', category: '', page: 1 });
  }

  const hasFilters = Boolean(
    filters.status || filters.priority || filters.category
  );

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>
            {user?.role === 'manager'
              ? 'All Maintenance Requests'
              : 'My Maintenance Requests'}
          </h1>
          <p className="muted mono small">
            {pagination.total} total request{pagination.total === 1 ? '' : 's'}
          </p>
        </div>

        {user?.role === 'tenant' && (
          <Link to="/requests/new" className="button button-primary">
            <Icon name="plus" size={16} />
            New Request
          </Link>
        )}
      </div>

      <section className="panel filter-bar">
        <span className="filter-label">
          <Icon name="filter" size={15} />
          Filters
        </span>
        <select
          aria-label="Filter by status"
          value={filters.status}
          onChange={(e) => updateFilter('status', e.target.value)}
        >
          <option value="">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by priority"
          value={filters.priority}
          onChange={(e) => updateFilter('priority', e.target.value)}
        >
          <option value="">All Priorities</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by category"
          value={filters.category}
          onChange={(e) => updateFilter('category', e.target.value)}
        >
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        {hasFilters && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={clearFilters}
          >
            Clear
          </button>
        )}
      </section>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card empty-state">Loading requests...</div>
      ) : requests.length === 0 ? (
        <div className="card empty-state">
          <p>No maintenance requests match your current view.</p>
          {user?.role === 'tenant' && !hasFilters && (
            <Link to="/requests/new" className="btn btn-primary">
              Submit your first request
            </Link>
          )}
        </div>
      ) : (
        <div className="request-list">
          {requests.map((item) => (
            <Link
              key={item._id}
              to={`/requests/${item._id}`}
              className="card request-card"
            >
              <div className="request-card-top">
                <h3>{item.title}</h3>
                <div className="badge-row">
                  <PriorityBadge priority={item.priority} />
                  <StatusBadge status={item.status} />
                </div>
              </div>
              <p className="muted request-preview">{item.description}</p>
              <div className="request-meta small muted">
                <span>Category: {item.category}</span>
                {user?.role === 'manager' && item.createdBy?.name && (
                  <span>Tenant: {item.createdBy.name}</span>
                )}
                <span>
                  Assigned: {item.assignedTo?.name || 'Unassigned'}
                </span>
                <span>
                  Created: {new Date(item.createdAt).toLocaleDateString()}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="pagination-bar">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={pagination.page <= 1}
            onClick={() =>
              setFilters((prev) => ({ ...prev, page: prev.page - 1 }))
            }
          >
            Previous
          </button>
          <span className="small muted">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={pagination.page >= pagination.totalPages}
            onClick={() =>
              setFilters((prev) => ({ ...prev, page: prev.page + 1 }))
            }
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
