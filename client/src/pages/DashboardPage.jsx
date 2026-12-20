import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchDashboardApi } from '../api/dashboard.js';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge.jsx';

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    fetchDashboardApi()
      .then((data) => {
        if (active) {
          setStats(data);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Failed to load dashboard');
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
  }, []);

  if (loading) {
    return <div className="card empty-state">Loading manager dashboard...</div>;
  }

  if (error || !stats) {
    return (
      <div className="alert alert-error">
        {error || 'Dashboard data unavailable'}
      </div>
    );
  }

  const { countsByStatus, oldestUnresolved, averageResolutionTime } = stats;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>Manager Dashboard</h1>
          <p className="muted">
            Live building maintenance backlog and turnaround metrics.
          </p>
        </div>
        <Link to="/requests" className="btn btn-secondary">
          View All Requests
        </Link>
      </div>

      <section className="stat-grid">
        {Object.entries(countsByStatus).map(([status, count]) => (
          <div key={status} className="card stat-card">
            <span className="muted small">{status}</span>
            <strong className="stat-value">{count}</strong>
          </div>
        ))}
        <div className="card stat-card stat-highlight">
          <span className="muted small">Avg Open → Resolved</span>
          <strong className="stat-value">
            {averageResolutionTime.averageResolutionHours !== null
              ? `${averageResolutionTime.averageResolutionHours}h`
              : '—'}
          </strong>
          <span className="muted small">
            {averageResolutionTime.resolvedCount} resolved
          </span>
        </div>
      </section>

      <section className="card stack">
        <h2>Oldest Unresolved Requests</h2>
        {oldestUnresolved.length === 0 ? (
          <p className="muted">All requests are resolved or closed.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Request</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Assigned</th>
                  <th>Age</th>
                </tr>
              </thead>
              <tbody>
                {oldestUnresolved.map((req) => (
                  <tr key={req._id}>
                    <td>
                      <Link to={`/requests/${req._id}`}>{req.title}</Link>
                    </td>
                    <td>
                      <StatusBadge status={req.status} />
                    </td>
                    <td>
                      <PriorityBadge priority={req.priority} />
                    </td>
                    <td>{req.assignedTo?.name || 'Unassigned'}</td>
                    <td>{req.ageHours}h</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
