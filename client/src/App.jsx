import { lazy, Suspense, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './context';
import { Alert, Icon, Loading } from './components';
import AuthPage from './pages/AuthPage';
import Library from './pages/Library';
const ResourceDetail = lazy(() => import('./pages/ResourceDetail'));
import Upload from './pages/Upload';
import MyUploads from './pages/MyUploads';
import Admin from './pages/Admin';
import Account from './pages/Account';
import AccountLink from './pages/AccountLink';
import AdminConfirmation from './AdminConfirmation';

function Protected({ roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (roles && !roles.includes(user.role)) return <div className="container py-5"><Alert>You do not have access to this page.</Alert><Link to="/">Return to the library</Link></div>;
  return <Outlet />;
}

function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const navigate = useNavigate();
  const canUpload = ['Contributor', 'Admin'].includes(user.role);
  async function signOut() {
    setLeaving(true); setError('');
    try { await logout(); navigate('/login'); } catch (error) { setError(error.message); } finally { setLeaving(false); }
  }
  return <>
    <a className="visually-hidden-focusable skip-link" href="#main">Skip to content</a>
    <header className="site-header"><div className="container app-container header-content">
      <Link to="/" className="brand"><span className="brand-mark"><Icon name="book-half" /></span>Exam<span className="brand-light">Prep</span><span className="brand-dot">.</span></Link>
      <button className="btn mobile-toggle" aria-label="Toggle navigation" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="list" /></button>
      <nav className={`main-nav ${open ? 'is-open' : ''}`} aria-label="Main navigation" onClick={() => setOpen(false)}>
        <NavLink to="/account"><Icon name="person-circle" /> Account & updates</NavLink>
        <NavLink to="/" end><Icon name="grid" /> Resource library</NavLink>
        {canUpload && <NavLink to="/my-uploads"><Icon name="folder2" /> My uploads</NavLink>}
        {user.role === 'Admin' && <NavLink to="/admin"><Icon name="shield-check" /> Administration</NavLink>}
      </nav>
      <div className="account-area"><span className="avatar">{user.name[0].toUpperCase()}</span><div className="account-name"><strong>{user.name}</strong><span>{user.role}</span></div><button className="btn btn-sm signout" title="Sign out" aria-label="Sign out" disabled={leaving} onClick={signOut}><Icon name="box-arrow-right" /></button></div>
    </div></header>
    <main id="main" className="container app-container main-content"><Alert>{error}</Alert><Outlet /></main>
    <footer className="site-footer container app-container"><span>ExamPrep <span className="mx-2">/</span> Learn better, together.</span><span>Department of Creative Technologies</span></footer>
  </>;
}

export default function App() {
  return <><AdminConfirmation /><Routes>
    <Route path="/login" element={<AuthPage />} />
    <Route path="/register" element={<AuthPage register />} />
    {["forgot-password", "reset-password", "verify-email", "resend-verification"].map(mode => <Route key={mode} path={`/${mode}`} element={<AccountLink key={mode} mode={mode} />} />)}
    <Route element={<Protected />}><Route element={<Layout />}>
      <Route index element={<Library />} />
      <Route path="account" element={<Account />} />
      <Route path="resources/:id" element={<Suspense fallback={<Loading />}><ResourceDetail /></Suspense>} />
      <Route element={<Protected roles={['Contributor', 'Admin']} />}>
        <Route path="upload" element={<Upload />} /><Route path="my-uploads" element={<MyUploads />} />
        <Route path="resources/:id/edit" element={<Upload />} />
      </Route>
      <Route element={<Protected roles={['Admin']} />}><Route path="admin" element={<Admin />} /></Route>
      <Route path="*" element={<div className="py-5"><h1>Page not found</h1><Link to="/">Back to the library</Link></div>} />
    </Route></Route>
  </Routes></>;
}
