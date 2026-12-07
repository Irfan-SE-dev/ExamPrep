import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth, useRemote } from '../context';
import { Alert, Loading } from '../components';

export function SecurityEvents() {
  const { data, error, loading, reload } = useRemote('/admin/security-events');
  return <section className="panel"><div className="section-heading"><h2>Security events</h2><button className="btn btn-outline-primary" onClick={reload}>Refresh</button></div><p className="small text-secondary">Latest 100 events. Retained for 90 days. Passwords and account tokens are never included.</p><Alert>{error}</Alert>{loading ? <Loading /> : <div className="table-responsive"><table className="table"><thead><tr><th>Time</th><th>Account</th><th>Action</th><th>Result</th></tr></thead><tbody>{data?.events.map(event => <tr key={event._id}><td>{new Date(event.createdAt).toLocaleString()}</td><td>{event.actor?.name || 'Unknown account'}</td><td>{event.action}</td><td>{event.outcome} {event.status || ''}</td></tr>)}</tbody></table></div>}</section>;
}

export function Analytics() {
  const { data, error, loading } = useRemote('/admin/analytics');
  if (loading) return <Loading />;
  if (error) return <Alert>{error}</Alert>;
  function download() {
    const cell = value => `"${String(value ?? '').replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"', '""')}"`;
    const rows = [['Section', 'Name', 'Value'], ...data.resources.map(row => ['Resources', row._id, row.count]), ...data.users.map(row => ['Accounts', row._id, row.count]), ...data.bySubject.map(row => ['Subject', row.name, row.count]), ...data.topRated.map(row => ['Top rated', row.title, row.average]), ['Reports', 'Unresolved', data.unresolvedReports]];
    const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = 'examprep-analytics.csv'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const max = Math.max(1, ...data.bySubject.map(row => row.count));
  return <><div className="section-heading"><h2>Platform analytics</h2><button className="btn btn-outline-primary" onClick={download}>Export CSV</button></div><div className="row g-3 mb-4">{[...data.resources.map(row => [row._id + ' resources', row.count]), ['Enabled accounts', data.enabledAccounts], ['Unresolved reports', data.unresolvedReports]].map(([label, value]) => <div className="col-sm-6 col-lg-3" key={label}><section className="panel"><strong className="fs-2">{value}</strong><p className="mb-0 text-capitalize">{label}</p></section></div>)}</div>
    <section className="panel mb-4"><h3>Uploads by subject</h3>{data.bySubject.map(row => <div className="mb-3" key={row._id}><div className="d-flex justify-content-between"><span>{row.name || 'Unknown subject'}</span><strong>{row.count}</strong></div><div className="progress" role="img" aria-label={`${row.name}: ${row.count} uploads`}><div className="progress-bar" style={{ width: `${row.count / max * 100}%` }} /></div></div>)}</section>
    <section className="panel mb-4"><h3>Accounts by role</h3>{data.users.map(row => <p key={row._id}>{row._id}: {row.count}</p>)}</section><section className="panel"><h3>Top-rated resources</h3>{data.topRated.length ? data.topRated.map(row => <p key={row._id}><Link to={`/resources/${row._id}`}>{row.title}</Link> · {row.average.toFixed(1)}/5 ({row.count} ratings)</p>) : <p>No ratings yet.</p>}</section></>;
}

export function AccessControls({ account, reload }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function update(changes) {
    if (!window.confirm(`Update access for ${account.name}? Their existing sessions will be signed out.`)) return;
    setBusy(true); setError('');
    try { await api(`/admin/users/${account.id}/access`, { method: 'PATCH', body: changes }); reload(); } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  if (account.id === user.id) return <span>Your account</span>;
  return <><div className="d-flex gap-2 justify-content-end flex-wrap"><select className="form-select form-select-sm w-auto" aria-label={`Role for ${account.name}`} value={account.role} disabled={busy} onChange={event => update({ role: event.target.value })}>{['Viewer', 'Contributor', 'Admin'].map(role => <option key={role}>{role}</option>)}</select><button className="btn btn-outline-danger btn-sm" disabled={busy} onClick={() => update({ suspended: !account.suspended })}>{account.suspended ? 'Restore account' : 'Suspend'}</button></div><Alert>{error}</Alert></>;
}

export function ResourceControls({ resource, reload }) {
  const subjects = useRemote('/subjects');
  const reports = useRemote(`/admin/resources/${resource._id}/reports`);
  const [subject, setSubject] = useState(resource.subject?._id || '');
  const [clo, setClo] = useState(resource.clo || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function update(body, remove = false) {
    if (remove && !window.confirm(`Permanently delete “${resource.title}” and its file?`)) return;
    setBusy(true); setError('');
    try { await api(`/admin/resources/${resource._id}${remove ? '' : '/details'}`, { method: remove ? 'DELETE' : 'PATCH', body: remove ? undefined : body }); reload(); reports.reload(); } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  return <details className="mt-3"><summary>Manage resource and reports</summary><div className="pt-3"><Alert>{error || subjects.error || reports.error}</Alert>
    <div className="d-flex gap-2 flex-wrap mb-3"><button className="btn btn-outline-primary btn-sm" disabled={busy} onClick={() => update({ recommended: !resource.recommended })}>{resource.recommended ? 'Remove recommendation' : 'Recommend'}</button><button className="btn btn-outline-secondary btn-sm" disabled={busy} onClick={() => update({ status: resource.status === 'archived' ? 'pending' : 'archived' })}>{resource.status === 'archived' ? 'Return to review' : 'Archive'}</button><button className="btn btn-outline-danger btn-sm" disabled={busy} onClick={() => update({}, true)}>Delete permanently</button></div>
    <form className="d-flex gap-2 flex-wrap mb-3" onSubmit={event => { event.preventDefault(); update({ subject, clo }); }}><select aria-label={`Subject for ${resource.title}`} className="form-select w-auto" value={subject} onChange={event => { setSubject(event.target.value); setClo(''); }} required><option value="">Choose subject</option>{subjects.data?.subjects.map(row => <option key={row._id} value={row._id}>{row.code}</option>)}</select><select aria-label={`CLO for ${resource.title}`} className="form-select w-auto" value={clo} onChange={event => setClo(event.target.value)} required><option value="">Choose CLO</option>{subjects.data?.subjects.find(row => row._id === subject)?.clos.map(row => <option key={row._id} value={row._id}>{row.code}</option>)}</select><button className="btn btn-outline-primary" disabled={busy}>Correct tags</button></form>
    {reports.data?.reports.map(report => <p key={report._id}><strong>{report.kind}</strong>: {report.reason} — {report.user?.name || 'Unknown user'}</p>)}{!!reports.data?.reports.length && <button className="btn btn-outline-primary btn-sm" disabled={busy} onClick={() => update({ resolveReports: true })}>Resolve reports</button>}
  </div></details>;
}
