import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { Alert } from '../components';

export default function AccountLink({ mode }) {
  const [token] = useState(() => window.location.hash.slice(1));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const titles = { 'forgot-password': 'Reset your password', 'reset-password': 'Choose a new password', 'verify-email': 'Verify your email', 'resend-verification': 'Resend verification' };
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const result = await api(`/auth/${mode}`, { method: 'POST', body: { ...Object.fromEntries(new FormData(event.currentTarget)), token } });
      setNotice(result.message);
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  return <main className="container py-5" style={{ maxWidth: 540 }}><section className="panel"><h1 className="h3">{titles[mode]}</h1><Alert>{error}</Alert><Alert type="success">{notice}</Alert>{!notice && <form onSubmit={submit}>
    {['forgot-password', 'resend-verification'].includes(mode) && <><label className="form-label" htmlFor="link-email">Email address</label><input id="link-email" name="email" type="email" autoComplete="email" className="form-control mb-3" required /></>}
    {mode === 'reset-password' && <><label className="form-label" htmlFor="reset-password">New password</label><input id="reset-password" name="password" type="password" autoComplete="new-password" minLength={10} maxLength={72} className="form-control mb-3" required /></>}
    {['reset-password', 'verify-email'].includes(mode) && !token ? <Alert>This link is incomplete. Request a new email.</Alert> : <button className="btn btn-primary" disabled={busy}>{busy ? 'Please wait…' : mode === 'verify-email' ? 'Verify email' : 'Continue'}</button>}
    </form>}<p className="mt-3 mb-0"><Link to="/login">Back to sign in</Link></p></section></main>;
}
