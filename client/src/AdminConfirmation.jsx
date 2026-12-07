import { useEffect, useRef, useState } from 'react';
import { api, setReauthenticationHandler } from './api';
import { Alert } from './components';

export default function AdminConfirmation() {
  const dialog = useRef(null), pending = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  useEffect(() => {
    setReauthenticationHandler(() => new Promise((resolve, reject) => {
      pending.current = { resolve, reject }; setPassword(''); setError(''); dialog.current.showModal();
    }));
    return () => { setReauthenticationHandler(null); pending.current?.reject(new Error('Admin confirmation cancelled.')); };
  }, []);
  function cancel() {
    if (busy) return;
    pending.current?.reject(new Error('Admin action cancelled.')); pending.current = null; dialog.current.close(); setPassword('');
  }
  async function confirm(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await api('/auth/reauthenticate', { method: 'POST', body: { password } });
      pending.current?.resolve(); pending.current = null; dialog.current.close(); setPassword('');
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  return <dialog ref={dialog} aria-labelledby="admin-confirm-title" onCancel={event => { event.preventDefault(); cancel(); }} className="admin-confirmation"><form onSubmit={confirm}><h2 id="admin-confirm-title" className="h4">Confirm Admin action</h2><p>Enter your current password to allow Admin changes for the next 10 minutes.</p><Alert>{error}</Alert><label htmlFor="admin-confirm-password" className="form-label">Admin password</label><input id="admin-confirm-password" autoFocus type="password" autoComplete="current-password" className="form-control mb-3" value={password} onChange={event => setPassword(event.target.value)} required maxLength={72} /><div className="d-flex gap-2"><button className="btn btn-primary" disabled={busy}>{busy ? 'Checking…' : 'Confirm password'}</button><button type="button" className="btn btn-outline-secondary" disabled={busy} onClick={cancel}>Cancel</button></div></form></dialog>;
}
