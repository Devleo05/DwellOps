import { useEffect, useState } from 'react';
import { fetchHealth } from './api/health.js';

export default function App() {
  const [status, setStatus] = useState('checking');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    fetchHealth()
      .then((data) => {
        if (active) {
          setStatus(data.status || 'ok');
        }
      })
      .catch((err) => {
        if (active) {
          setStatus('unavailable');
          setError(err.message);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="app-shell">
      <h1>DwellOps</h1>
      <p>Residential maintenance request tracker.</p>
      <p className="status-line">
        API status: <strong>{status}</strong>
        {error ? ` (${error})` : ''}
      </p>
    </main>
  );
}
