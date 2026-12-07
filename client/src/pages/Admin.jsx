import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useRemote } from '../context';
import { Analytics, AccessControls, ResourceControls, SecurityEvents } from './AdminTools';
import { Alert, Empty, Icon, Loading, Pagination, Status, typeLabel } from '../components';

function Moderation() {
  const [status, setStatus] = useState('pending');
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useRemote(`/admin/resources?status=${status}&page=${page}`);
  const [active, setActive] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  async function review(id, decision) {
    setBusy(true); setActionError(''); setNotice('');
    try {
      await api(`/admin/resources/${id}`, { method: 'PATCH', body: { status: decision, reason } });
      setActive(''); setReason(''); setNotice(`Resource ${decision}.`); reload();
    } catch (error) { setActionError(error.message); } finally { setBusy(false); }
  }
  return <><div className="section-heading"><div><h2>Resource moderation</h2><p className="text-secondary small mb-0">Check content and CLO alignment before publishing.</p></div><select className="form-select w-auto" aria-label="Moderation status" value={status} onChange={event => { setStatus(event.target.value); setPage(1); setActive(''); setNotice(''); }}><option value="pending">Pending review</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="flagged">Flagged reports</option><option value="archived">Archived</option></select></div>
    <Alert>{error || actionError}</Alert><Alert type="success">{notice}</Alert>
    {loading ? <Loading /> : !error && (data?.resources.length ? <div className="moderation-list">{data.resources.map(resource => <article className="panel moderation-item" key={resource._id}>
      <div className="d-flex justify-content-between gap-3"><div><div className="d-flex flex-wrap gap-2 mb-2"><span className="clo-tag">{resource.subject?.code} · {resource.cloInfo?.code}</span><Status status={resource.status} /></div><h3><Link to={`/resources/${resource._id}`}>{resource.title}</Link></h3><p className="text-secondary mb-2">{resource.description || 'No description added.'}</p><span className="small text-secondary">{resource.uploader?.name} · {typeLabel(resource)} · {new Date(resource.createdAt).toLocaleDateString()}</span></div><Link className="btn btn-outline-secondary btn-sm align-self-start text-nowrap" to={`/resources/${resource._id}`}><Icon name="eye" /> Preview</Link></div>
      {resource.rejectionReason && <p className="small mt-3 mb-0"><strong>Feedback:</strong> {resource.rejectionReason}</p>}
      {status === 'pending' && <div className="moderation-actions"><button className="btn btn-primary btn-sm" disabled={busy} onClick={() => review(resource._id, 'approved')}><Icon name="check2" /> Approve</button><button className="btn btn-outline-danger btn-sm" disabled={busy} onClick={() => { setActive(active === resource._id ? '' : resource._id); setReason(''); }}>Reject</button>
        {active === resource._id && <form className="rejection-form" onSubmit={event => { event.preventDefault(); review(resource._id, 'rejected'); }}><label className="form-label" htmlFor={`reason-${resource._id}`}>Help the Contributor understand what needs to change</label><textarea className="form-control mb-2" id={`reason-${resource._id}`} value={reason} onChange={event => setReason(event.target.value)} minLength={3} maxLength={500} required placeholder="Reason for rejection" /><button className="btn btn-danger btn-sm" disabled={busy}>Confirm rejection</button></form>}
      </div>}
      <ResourceControls resource={resource} reload={reload} />
    </article>)}</div> : <Empty title={status === 'pending' ? 'You’re all caught up' : `No ${status} resources`} icon="check2-circle">{status === 'pending' ? 'New contributions will appear here when they are ready for review.' : 'Resources with this status will appear here.'}</Empty>)}
    {data && <Pagination page={page} pages={data.pages} onChange={setPage} />}
  </>;
}

function SubjectEditor({ subject, onSave, onCancel }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await api(`/admin/subjects${subject ? `/${subject._id}` : ''}`, { method: subject ? 'PUT' : 'POST', body: Object.fromEntries(new FormData(event.currentTarget)) });
      onSave();
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  return <form className="panel mb-4 editor-panel" onSubmit={submit}><h3>{subject ? 'Edit subject' : 'Add a subject'}</h3><Alert>{error}</Alert><div className="row g-3"><div className="col-md-3"><label htmlFor="subject-code" className="form-label">Code</label><input id="subject-code" className="form-control" name="code" defaultValue={subject?.code} required minLength={2} maxLength={20} placeholder="SE-210" /></div><div className="col-md-9"><label htmlFor="subject-name" className="form-label">Subject name</label><input id="subject-name" className="form-control" name="name" defaultValue={subject?.name} required minLength={2} maxLength={100} placeholder="Software Requirement Engineering" /></div></div><div className="d-flex gap-2 mt-3"><button className="btn btn-primary btn-sm" disabled={busy}>Save subject</button><button className="btn btn-link btn-sm" type="button" onClick={onCancel}>Cancel</button></div></form>;
}

function CloEditor({ subject, clo, onSave, onCancel }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await api(`/admin/subjects/${subject._id}/clos${clo ? `/${clo._id}` : ''}`, { method: clo ? 'PUT' : 'POST', body: Object.fromEntries(new FormData(event.currentTarget)) });
      onSave();
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  return <form className="clo-editor" onSubmit={submit}><h4>{clo ? 'Edit learning outcome' : 'Add a learning outcome'}</h4><Alert>{error}</Alert><div className="row g-3"><div className="col-md-3"><label htmlFor={`clo-code-${subject._id}`} className="form-label">CLO code</label><input id={`clo-code-${subject._id}`} className="form-control" name="code" defaultValue={clo?.code} required maxLength={20} placeholder="CLO-1" /></div><div className="col-md-9"><label htmlFor={`clo-description-${subject._id}`} className="form-label">Description</label><input id={`clo-description-${subject._id}`} className="form-control" name="description" defaultValue={clo?.description} required minLength={3} maxLength={300} placeholder="Describe what the student should be able to do" /></div></div><div className="d-flex gap-2 mt-3"><button className="btn btn-primary btn-sm" disabled={busy}>Save CLO</button><button type="button" className="btn btn-link btn-sm" onClick={onCancel}>Cancel</button></div></form>;
}

function Subjects() {
  const { data, error, loading, reload } = useRemote('/subjects');
  const [editor, setEditor] = useState(null);
  const [cloEditor, setCloEditor] = useState(null);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  async function remove(path, label) {
    if (!window.confirm(`Delete ${label}? Subjects and CLOs used by a resource cannot be deleted.`)) return;
    setBusy(true); setActionError('');
    try { await api(path, { method: 'DELETE' }); reload(); } catch (error) { setActionError(error.message); } finally { setBusy(false); }
  }
  return <><div className="section-heading"><div><h2>Subjects & learning outcomes</h2><p className="text-secondary small mb-0">Keep every contribution connected to the curriculum.</p></div><button className="btn btn-primary btn-sm" onClick={() => { setEditor('new'); setCloEditor(null); }}><Icon name="plus-lg" /> Add subject</button></div><Alert>{error || actionError}</Alert>
    {editor && <SubjectEditor key={editor === 'new' ? 'new' : editor._id} subject={editor === 'new' ? null : editor} onSave={() => { setEditor(null); reload(); }} onCancel={() => setEditor(null)} />}
    {loading ? <Loading /> : data?.subjects.length ? data.subjects.map(subject => <article className="panel mb-3" key={subject._id}><div className="d-flex justify-content-between gap-3 flex-wrap"><div><span className="eyebrow">{subject.code}</span><h3 className="mt-1">{subject.name}</h3></div><div className="d-flex gap-2 align-items-start"><button className="btn btn-outline-secondary btn-sm" onClick={() => { setEditor(subject); setCloEditor(null); }}>Edit</button><button className="btn btn-outline-danger btn-sm" disabled={busy} onClick={() => remove(`/admin/subjects/${subject._id}`, subject.name)}>Delete</button></div></div>
      <div className="clo-list">{subject.clos.map(clo => <div key={clo._id} className="clo-row"><span className="clo-tag">{clo.code}</span><span className="flex-grow-1 small">{clo.description}</span><button className="btn btn-link btn-sm" aria-label={`Edit ${subject.code} ${clo.code}`} onClick={() => setCloEditor({ subject, clo })}><Icon name="pencil" /></button><button className="btn btn-link text-danger btn-sm" disabled={busy} aria-label={`Delete ${subject.code} ${clo.code}`} onClick={() => remove(`/admin/subjects/${subject._id}/clos/${clo._id}`, clo.code)}><Icon name="trash3" /></button></div>)}</div>
      {cloEditor?.subject._id === subject._id ? <CloEditor key={cloEditor.clo?._id || 'new'} subject={subject} clo={cloEditor.clo} onSave={() => { setCloEditor(null); reload(); }} onCancel={() => setCloEditor(null)} /> : <button className="btn btn-link btn-sm mt-3 p-0" onClick={() => { setCloEditor({ subject, clo: null }); setEditor(null); }}><Icon name="plus" /> Add CLO</button>}
    </article>) : !error && <Empty title="Start with a subject">Add a subject, then create the learning outcomes that resources will support.</Empty>}
  </>;
}

function Users() {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useRemote(`/admin/users?page=${page}`);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState('');
  async function promote(id) {
    setBusy(id); setActionError('');
    try { await api(`/admin/users/${id}/promote`, { method: 'PATCH' }); reload(); } catch (error) { setActionError(error.message); } finally { setBusy(''); }
  }
  return <><div className="section-heading"><div><h2>People & permissions</h2><p className="text-secondary small mb-0">New accounts are Viewers. Invite them to contribute when they’re ready.</p></div></div><Alert>{error || actionError}</Alert>
    {loading ? <Loading /> : data && <div className="panel p-0 overflow-hidden"><div className="table-responsive"><table className="table align-middle mb-0"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th><span className="visually-hidden">Actions</span></th></tr></thead><tbody>{data.users.map(user => <tr key={user.id}><td className="fw-semibold">{user.name}</td><td>{user.email}</td><td><span className="clo-tag">{user.role}</span></td><td className="text-end">{user.role === 'Viewer' && <button className="btn btn-outline-primary btn-sm text-nowrap" disabled={!!busy} onClick={() => promote(user.id)}>{busy === user.id ? 'Promoting…' : 'Make Contributor'}</button>}<AccessControls account={user} reload={reload} /></td></tr>)}</tbody></table></div></div>}
    {data && <Pagination page={page} pages={data.pages} onChange={setPage} />}
  </>;
}

export default function Admin() {
  const [tab, setTab] = useState('moderation');
  return <><div className="page-heading"><div><span className="eyebrow">A LITTLE CARE KEEPS THE LIBRARY USEFUL</span><h1>Administration</h1><p>Review contributions, organize the curriculum, and grow the community.</p></div><span className="admin-seal"><Icon name="shield-check" /> Admin workspace</span></div>
    <nav className="admin-tabs" aria-label="Administration sections">{[['moderation', 'inbox', 'Moderation'], ['subjects', 'journal-bookmark', 'Subjects & CLOs'], ['users', 'people', 'People'], ['analytics', 'bar-chart', 'Analytics'], ['security', 'shield-lock', 'Security']].map(([key, icon, label]) => <button key={key} className={tab === key ? 'active' : ''} aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}><Icon name={icon} /> {label}</button>)}</nav>
    {tab === 'moderation' ? <Moderation /> : tab === 'subjects' ? <Subjects /> : tab === 'analytics' ? <Analytics /> : tab === 'security' ? <SecurityEvents /> : <Users />}
  </>;
}
