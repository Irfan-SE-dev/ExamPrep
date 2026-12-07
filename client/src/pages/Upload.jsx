import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth, useRemote } from '../context';
import { Alert, Icon, Loading, sizeLabel } from '../components';

export default function Upload() {
  const { id } = useParams();
  const { user } = useAuth();
  const previous = useRemote(id ? `/resources/${id}` : null);
  const existing = previous.data?.resource;
  const { data, loading, error: subjectsError } = useRemote('/subjects');
  const [subject, setSubject] = useState('');
  const [clo, setClo] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    if (existing) { setSubject(existing.subject?._id || ''); setClo(existing.clo || ''); }
  }, [existing]);
  async function submit(event) {
    event.preventDefault(); setError('');
    if (!file) { setError('Choose a file to upload.'); return; }
    if (file.size > 25 * 1024 * 1024) { setError('Files must be 25 MB or smaller.'); return; }
    setBusy(true);
    try {
      const result = await api(id ? `/resources/${id}/resubmit` : '/resources', { method: id ? 'PUT' : 'POST', body: new FormData(event.currentTarget) });
      navigate(`/resources/${result.resource._id}`, { state: { uploaded: true } });
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  if (loading || (id && previous.loading)) return <Loading />;
  if (id && (previous.error || !existing || existing.status !== 'rejected' || existing.uploader?._id !== user.id)) {
    return <><Alert>{previous.error || 'Only your own rejected submissions can be revised.'}</Alert><Link to="/my-uploads">Back to My uploads</Link></>;
  }
  return <><Link to="/my-uploads" className="back-link"><Icon name="arrow-left" /> My uploads</Link><div className="page-heading"><div><span className="eyebrow">PASS THE KNOWLEDGE ON</span><h1>{id ? 'Revise your resource' : 'Share a resource'}</h1><p>Turn your study notes into someone else’s starting point.</p></div></div>
    <div className="row g-4"><div className="col-lg-8"><section className="panel"><Alert>{subjectsError || error}</Alert>{id && <Alert type="warning"><strong>Review feedback:</strong> {existing.rejectionReason} Upload a corrected file to request another review.</Alert>}<form onSubmit={submit}>
      <div className="mb-4"><label htmlFor="title" className="form-label">Resource title</label><input id="title" className="form-control" name="title" defaultValue={existing?.title} required minLength={3} maxLength={150} placeholder="e.g. Requirements elicitation — revision notes" /></div>
      <div className="mb-4"><label htmlFor="description" className="form-label">Description <span className="text-secondary fw-normal">(optional)</span></label><textarea id="description" className="form-control" rows={4} name="description" defaultValue={existing?.description} maxLength={2000} placeholder="What will your peers learn from this resource?" /></div>
      <div className="row g-3 mb-4"><div className="col-md-6"><label htmlFor="subject" className="form-label">Subject</label><select id="subject" name="subject" className="form-select" required value={subject} onChange={event => { setSubject(event.target.value); setClo(''); }}><option value="">Choose a subject</option>{data?.subjects.map(row => <option key={row._id} value={row._id}>{row.code} · {row.name}</option>)}</select></div><div className="col-md-6"><label htmlFor="clo" className="form-label">Course Learning Outcome</label><select id="clo" name="clo" className="form-select" required disabled={!subject} value={clo} onChange={event => setClo(event.target.value)}><option value="">Choose a CLO</option>{data?.subjects.find(row => row._id === subject)?.clos.map(row => <option key={row._id} value={row._id}>{row.code} · {row.description}</option>)}</select></div></div>
      <div className="row g-3 mb-4"><div className="col-md-6"><label htmlFor="category" className="form-label">Resource category</label><select id="category" name="category" className="form-select" defaultValue={existing?.category || 'notes'}><option value="notes">Notes</option><option value="past-paper">Past paper</option><option value="code">Code snippet</option><option value="diagram">Diagram</option><option value="other">Other</option></select></div><div className="col-md-6"><label htmlFor="language" className="form-label">Text preview mode</label><select id="language" name="language" className="form-select" defaultValue={existing?.language || 'plain'}><option value="plain">Plain text</option><option value="cpp">C++</option><option value="python">Python</option><option value="latex">LaTeX formula</option></select><p className="form-text">Applies to UTF-8 TXT uploads. Upload code or a formula as a .txt file.</p></div></div>
      <div className="file-drop mb-4"><Icon name="cloud-arrow-up" /><label htmlFor="file" className="form-label d-block">Choose your study resource</label><p className="small text-secondary">PDF, PNG, JPEG, or UTF-8 TXT / up to 25 MB per file / account limit: 250 MiB and 100 files</p><input id="file" name="file" className="form-control" type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" required onChange={event => setFile(event.target.files[0] || null)} />{file && <p className="small mt-2 mb-0">{file.name} · {sizeLabel(file.size)}</p>}</div>
      <div className="d-flex gap-3 align-items-center"><button className="btn btn-primary" disabled={busy || !!subjectsError || !data?.subjects.length}>{busy ? 'Uploading…' : id ? 'Resubmit for review' : 'Submit for review'} <Icon name="arrow-right" /></button><Link to="/my-uploads" className="btn btn-link">Cancel</Link></div>
    </form></section></div><aside className="col-lg-4"><section className="panel tips-panel"><Icon name="lightbulb" className="tips-icon" /><h2>A good contribution goes further.</h2><p>Give your resource a clear title, choose the subject and CLO it supports, and share materials you have permission to distribute.</p><hr /><h3>What happens next?</h3><p className="mb-0">Your upload stays pending until an Admin reviews it. You can check its status in My uploads.</p>{data?.subjects.length === 0 && <Alert type="warning">An Admin needs to add a subject and CLO before you can upload.</Alert>}</section></aside></div>
  </>;
}
