import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth, useRemote } from '../context';
import { Alert, Loading } from '../components';

export default function Account() {
  const { user, setUser } = useAuth();
  const profile = useRemote('/auth/profile');
  const inbox = useRemote('/auth/notifications');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(event, path, method) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    const form = event.currentTarget;
    try {
      const result = await api(path, { method, body: Object.fromEntries(new FormData(form)) });
      if (result.user) setUser(result.user); else form.reset();
      setNotice(result.message || 'Profile saved.');
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  async function read(id) {
    setError('');
    try { await api(`/auth/notifications/${id}/read`, { method: 'PATCH' }); inbox.reload(); } catch (error) { setError(error.message); }
  }
  return <><div className="page-heading"><div><h1>Your account</h1><p>Manage your profile, ratings, and updates.</p></div></div><Alert>{error}</Alert><Alert type="success">{notice}</Alert>
    <div className="row g-4"><div className="col-lg-5"><section className="panel mb-4"><h2 className="h4">Profile</h2><p>{user.email} · {user.role} · {user.emailVerified ? 'Email verified' : 'Email unverified'}</p>
      {!user.emailVerified && <button className="btn btn-link p-0 mb-3" disabled={busy} onClick={async () => { setBusy(true); setError(''); try { const result = await api('/auth/resend-verification', { method: 'POST', body: { email: user.email } }); setNotice(result.message); } catch (error) { setError(error.message); } finally { setBusy(false); } }}>Send verification email</button>}
      <form onSubmit={event => save(event, '/auth/profile', 'PATCH')}><label className="form-label" htmlFor="profile-name">Full name</label><input id="profile-name" name="name" className="form-control mb-3" defaultValue={user.name} minLength={2} maxLength={80} required /><button className="btn btn-primary" disabled={busy}>Save profile</button></form></section>
      <section className="panel"><h2 className="h4">Change password</h2><form onSubmit={event => save(event, '/auth/change-password', 'POST')}><label className="form-label" htmlFor="current-password">Current password</label><input id="current-password" name="currentPassword" type="password" autoComplete="current-password" className="form-control mb-3" required /><label className="form-label" htmlFor="new-password">New password</label><input id="new-password" name="password" type="password" autoComplete="new-password" className="form-control mb-3" minLength={10} maxLength={72} required /><button className="btn btn-primary" disabled={busy}>Change password</button></form></section>
    </div><div className="col-lg-7"><section className="panel mb-4"><h2 className="h4">Notifications {inbox.data ? `(${inbox.data.unread} unread)` : ''}</h2><Alert>{inbox.error}</Alert>{inbox.loading ? <Loading /> : inbox.data?.notifications.length ? <ul className="list-unstyled mb-0">{inbox.data.notifications.map(item => <li key={item._id} className="border-bottom py-3"><p className="mb-1">{item.message}</p><small className="text-secondary">{new Date(item.createdAt).toLocaleString()}</small><div className="d-flex gap-3">{item.resource && <Link to={`/resources/${item.resource}`}>View resource</Link>}{!item.read && <button className="btn btn-link btn-sm p-0" onClick={() => read(item._id)}>Mark read</button>}</div></li>)}</ul> : <p>No updates yet.</p>}</section>
      <section className="panel"><h2 className="h4">Your rating history</h2><Alert>{profile.error}</Alert>{profile.loading ? <Loading /> : <><p>{profile.data?.uploadCount || 0} uploads · Latest 100 ratings</p>{profile.data?.ratings.map(rating => <p key={rating._id}><Link to={`/resources/${rating.resource._id}`}>{rating.resource.title}</Link> · {rating.stars}/5</p>)}</>}</section></div></div>
  </>;
}
