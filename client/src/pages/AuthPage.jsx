import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context';
import { Alert, Icon, Loading } from '../components';

export default function AuthPage({ register = false }) {
  const { user, setUser, loading } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  if (loading) return <Loading />;
  if (user) return <Navigate to="/" replace />;
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const data = await api(`/auth/${register ? 'register' : 'login'}`, { method: 'POST', body: fields });
      if (data.verificationRequired) { setNotice(data.message); return; }
      setUser(data.user);
      navigate(location.state?.from || '/', { replace: true });
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  return <div className="auth-shell">
    <aside className="auth-story"><Link to="/" className="brand text-white"><span className="brand-mark"><Icon name="book-half" /></span>ExamPrep.</Link><div><span className="eyebrow text-white-50">YOUR SHARED STUDY SPACE</span><h1>Good notes.<br />Great company.<br /><em>Better prepared.</em></h1><p>A little knowledge shared goes a long way. Find trusted resources, connect them to your learning outcomes, and make your next study session count.</p><div className="auth-features"><span><Icon name="check-circle" /> CLO-aligned resources</span><span><Icon name="check-circle" /> Reviewed by faculty</span><span><Icon name="check-circle" /> Rated by your peers</span></div></div><small>Built for the Department of Creative Technologies.</small></aside>
    <section className="auth-form-area"><div className="auth-form-card"><span className="eyebrow">EXAMPREP COMMUNITY</span><h2>{register ? 'Make yourself at home.' : 'Welcome back.'}</h2><p className="text-secondary mb-4">{register ? 'Create your account and start exploring the library.' : 'Your next productive study session starts here.'}</p>
      <Alert>{error}</Alert><Alert type="success">{notice}</Alert>
      <form onSubmit={submit} key={register ? 'register' : 'login'}>
        {register && <div className="mb-3"><label className="form-label" htmlFor="name">Full name</label><input id="name" name="name" className="form-control" autoComplete="name" required minLength={2} maxLength={80} /></div>}
        <div className="mb-3"><label className="form-label" htmlFor="email">Email address</label><input id="email" name="email" type="email" className="form-control" placeholder="you@example.edu" autoComplete="email" required maxLength={254} /></div>
        <div className="mb-3"><label className="form-label" htmlFor="password">Password</label><input id="password" name="password" type="password" className="form-control" autoComplete={register ? 'new-password' : 'current-password'} minLength={10} maxLength={72} required />{register && <div className="form-text">At least 10 characters. Your account starts as a Viewer.</div>}</div>
        <button className="btn btn-primary w-100 mt-2" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'} <Icon name="arrow-right" /></button>
      </form>
      <p className="small mt-4">{register ? 'Already part of the community?' : 'New to ExamPrep?'} <Link to={register ? '/login' : '/register'} onClick={() => setError('')}>{register ? 'Sign in' : 'Create an account'}</Link></p>
      <p className="small"><Link to="/forgot-password">Forgot password?</Link> ? <Link to="/resend-verification">Resend verification</Link></p>
      <div className="auth-note"><Icon name="shield-check" /><span>Contributions are reviewed before they reach the library. Want to share your notes? Ask an Admin for Contributor access.</span></div>
    </div></section>
  </div>;
}
