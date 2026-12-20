const STATUS_CLASS = {
  Open: 'badge-open',
  'In Progress': 'badge-progress',
  Resolved: 'badge-resolved',
  Closed: 'badge-closed',
};

const PRIORITY_CLASS = {
  low: 'badge-low',
  medium: 'badge-medium',
  high: 'badge-high',
  urgent: 'badge-urgent',
};

export function StatusBadge({ status }) {
  return (
    <span className={`badge ${STATUS_CLASS[status] || ''}`}>{status}</span>
  );
}

export function PriorityBadge({ priority }) {
  return (
    <span className={`badge ${PRIORITY_CLASS[priority] || ''}`}>
      {priority}
    </span>
  );
}
