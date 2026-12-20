import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  addCommentApi,
  deleteRequestApi,
  getRequestApi,
  updateRequestApi,
  updateRequestStatusApi,
} from '../api/requests.js';
import Icon from '../components/Icon.jsx';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge.jsx';
import { useAuth } from '../hooks/useAuth.jsx';

const ALLOWED_NEXT_STATUSES = {
  Open: ['In Progress'],
  'In Progress': ['Resolved'],
  Resolved: ['Closed', 'In Progress'],
  Closed: [],
};

const CATEGORIES = ['plumbing', 'electrical', 'hvac', 'appliance', 'other'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

export default function RequestDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    title: '',
    description: '',
    category: 'other',
  });

  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    getRequestApi(id)
      .then((data) => {
        if (active) {
          setItem(data.request);
          setEditForm({
            title: data.request.title,
            description: data.request.description,
            category: data.request.category,
          });
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message || 'Failed to load request');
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
  }, [id]);

  async function handleStatusChange(nextStatus) {
    setActionError('');
    setBusy(true);
    try {
      const data = await updateRequestStatusApi(id, nextStatus);
      setItem(data.request);
    } catch (err) {
      setActionError(err.message || 'Could not update status');
    } finally {
      setBusy(false);
    }
  }

  async function handleManagerFieldUpdate(patch) {
    setActionError('');
    setBusy(true);
    try {
      const data = await updateRequestApi(id, patch);
      setItem(data.request);
    } catch (err) {
      setActionError(err.message || 'Could not update request');
    } finally {
      setBusy(false);
    }
  }

  async function handleTenantEditSubmit(event) {
    event.preventDefault();
    setActionError('');
    setBusy(true);
    try {
      const data = await updateRequestApi(id, editForm);
      setItem(data.request);
      setEditing(false);
    } catch (err) {
      setActionError(err.message || 'Could not save edits');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm('Delete this maintenance request permanently?')) {
      return;
    }
    setActionError('');
    setBusy(true);
    try {
      await deleteRequestApi(id);
      navigate('/requests');
    } catch (err) {
      setActionError(err.message || 'Could not delete request');
      setBusy(false);
    }
  }

  async function handleCommentSubmit(event) {
    event.preventDefault();
    if (!commentText.trim()) return;
    setActionError('');
    setCommentBusy(true);
    try {
      const data = await addCommentApi(id, commentText.trim());
      setItem(data.request);
      setCommentText('');
    } catch (err) {
      setActionError(err.message || 'Could not post comment');
    } finally {
      setCommentBusy(false);
    }
  }

  if (loading) {
    return <div className="card empty-state">Loading request...</div>;
  }

  if (error || !item) {
    return (
      <div className="stack">
        <div className="alert alert-error">{error || 'Request not found'}</div>
        <Link to="/requests" className="btn btn-secondary">
          Back to Requests
        </Link>
      </div>
    );
  }

  const isManager = user?.role === 'manager';
  const isOwner = item.createdBy?._id === user?._id;
  const isClosed = item.status === 'Closed';
  const canTenantEdit = !isManager && isOwner && item.status === 'Open';
  const canDelete = isManager || canTenantEdit;
  const nextStatuses = ALLOWED_NEXT_STATUSES[item.status] || [];
  const isAssignedToMe = item.assignedTo?._id === user?._id;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <Link to="/requests" className="small muted">
            ← Back to Requests
          </Link>
          <h1>{item.title}</h1>
          <div className="badge-row">
            <StatusBadge status={item.status} />
            <PriorityBadge priority={item.priority} />
            <span className="badge badge-neutral">{item.category}</span>
          </div>
        </div>

        <div className="action-row">
          {canTenantEdit && !editing && (
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setEditing(true)}
            >
              <Icon name="edit" size={15} />
              Edit
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              className="button button-danger"
              disabled={busy}
              onClick={handleDelete}
            >
              <Icon name="trash" size={15} />
              Delete
            </button>
          )}
        </div>
      </div>

      {actionError && <div className="alert alert-error">{actionError}</div>}

      <div className="split-grid">
        <div className="stack-lg">
          <section className="card stack">
            {editing ? (
              <form onSubmit={handleTenantEditSubmit} className="stack">
                <h3>Edit Request</h3>
                <label className="field">
                  <span>Title</span>
                  <input
                    type="text"
                    value={editForm.title}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        title: e.target.value,
                      }))
                    }
                    required
                  />
                </label>
                <label className="field">
                  <span>Description</span>
                  <textarea
                    rows={4}
                    value={editForm.description}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        description: e.target.value,
                      }))
                    }
                    required
                  />
                </label>
                <label className="field">
                  <span>Category</span>
                  <select
                    value={editForm.category}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        category: e.target.value,
                      }))
                    }
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="action-row">
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={busy}
                  >
                    Save Changes
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setEditing(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
                <h3>Description</h3>
                <p className="preserve-text">{item.description}</p>
                <div className="meta-grid small muted">
                  <div>
                    <strong>Reported by:</strong> {item.createdBy?.name || '—'}
                  </div>
                  <div>
                    <strong>Assigned to:</strong>{' '}
                    {item.assignedTo?.name || 'Unassigned'}
                  </div>
                  <div>
                    <strong>Created:</strong>{' '}
                    {new Date(item.createdAt).toLocaleString()}
                  </div>
                  <div>
                    <strong>Updated:</strong>{' '}
                    {new Date(item.updatedAt).toLocaleString()}
                  </div>
                </div>
              </>
            )}
          </section>

          {isManager && !isClosed && (
            <section className="card stack">
              <h3>Manager Controls</h3>
              <div className="controls-group">
                <div>
                  <div className="small muted">Transition Status</div>
                  <div className="action-row">
                    {nextStatuses.map((status) => (
                      <button
                        key={status}
                        type="button"
                        className="btn btn-primary"
                        disabled={busy}
                        onClick={() => handleStatusChange(status)}
                      >
                        {item.status === 'Resolved' && status === 'In Progress'
                          ? 'Reopen (In Progress)'
                          : `Move to ${status}`}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="field inline-field">
                  <span>Priority</span>
                  <select
                    value={item.priority}
                    disabled={busy}
                    onChange={(e) =>
                      handleManagerFieldUpdate({ priority: e.target.value })
                    }
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>

                <div>
                  <div className="small muted">Assignment</div>
                  <div className="action-row">
                    {!isAssignedToMe && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={busy}
                        onClick={() =>
                          handleManagerFieldUpdate({ assignedTo: user._id })
                        }
                      >
                        Assign to me
                      </button>
                    )}
                    {item.assignedTo && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={busy}
                        onClick={() =>
                          handleManagerFieldUpdate({ assignedTo: null })
                        }
                      >
                        Unassign
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          <section className="panel stack">
            <h3 className="inline-icon-heading">
              <Icon name="comment" size={17} />
              Comments (<span className="mono">{item.comments?.length || 0}</span>)
            </h3>

            {item.comments?.length ? (
              <ul className="comment-list">
                {item.comments.map((c) => (
                  <li key={c._id} className="comment-item">
                    <div className="comment-head small">
                      <strong>{c.author?.name || 'User'}</strong>
                      <span className="muted">
                        {new Date(c.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p>{c.text}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">No comments yet.</p>
            )}

            {isClosed ? (
              <div className="alert alert-warn small">
                Closed requests are read-only and cannot accept new comments.
              </div>
            ) : (
              <form onSubmit={handleCommentSubmit} className="stack">
                <textarea
                  rows={3}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write an update or question..."
                  required
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={commentBusy || !commentText.trim()}
                >
                  {commentBusy ? 'Posting...' : 'Add Comment'}
                </button>
              </form>
            )}
          </section>
        </div>

        <aside className="panel stack">
          <h3 className="inline-icon-heading">
            <Icon name="clock" size={17} />
            Status Timeline
          </h3>
          <ol className="timeline">
            {(item.statusHistory || []).map((entry, idx) => (
              <li key={`${entry.to}-${idx}`} className="timeline-item">
                <div className="timeline-title">
                  {entry.from ? `${entry.from} → ${entry.to}` : `Created (${entry.to})`}
                </div>
                <div className="small muted">
                  By {entry.changedBy?.name || 'User'} ·{' '}
                  {new Date(entry.at).toLocaleString()}
                </div>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  );
}
