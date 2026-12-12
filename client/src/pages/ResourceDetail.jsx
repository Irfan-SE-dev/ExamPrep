import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api, fileUrl } from '../api';
import { useAuth, useRemote } from '../context';
import { Alert, Icon, Loading, Status, sizeLabel, typeLabel } from '../components';
import hljs from 'highlight.js/lib/core';
import cpp from 'highlight.js/lib/languages/cpp';
import python from 'highlight.js/lib/languages/python';
import katex from 'katex';
import { useMemo } from 'react';
import 'highlight.js/styles/github.css';
import 'katex/dist/katex.min.css';
hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('python', python);

function TechnicalText({ text, language }) {
  const [mode, setMode] = useState(language || 'plain');
  let content = <pre className="text-preview">{text}</pre>;
  if (['cpp', 'python'].includes(mode) && text.length <= 64000) content = <pre className="text-preview"><code className={`hljs language-${mode}`} dangerouslySetInnerHTML={{ __html: hljs.highlight(text, { language: mode }).value }} /></pre>;
  if (mode === 'latex' && text.length <= 20000) {
    try { content = <div className="text-preview formula-preview" dangerouslySetInnerHTML={{ __html: katex.renderToString(text.trim(), { displayMode: true, throwOnError: true, trust: false, strict: 'error', maxExpand: 500, maxSize: 20, output: 'htmlAndMathml' }) }} />; }
    catch { content = <><Alert type="warning">This text could not be rendered as a formula. Use plain LaTeX without dollar delimiters.</Alert>{content}</>; }
  }
  return <><div className="p-3"><label htmlFor="preview-mode" className="form-label">Preview as</label><select id="preview-mode" className="form-select w-auto" value={mode} onChange={event => setMode(event.target.value)}><option value="plain">Plain text</option><option value="cpp">C++</option><option value="python">Python</option><option value="latex">LaTeX formula</option></select>{mode !== 'plain' && text.length > (mode === 'latex' ? 20000 : 64000) && <p className="small mt-2">This file is too long for formatted preview. Showing plain text.</p>}</div>{content}</>;
}

function Preview({ resource }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(resource.mimeType === 'text/plain');
  useEffect(() => {
    if (resource.mimeType !== 'text/plain') return;
    const controller = new AbortController();
    fetch(fileUrl(resource._id), { credentials: 'include', signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error('Preview unavailable. Please sign in again or try downloading the file.');
      const blob = await response.blob();
      const value = await blob.slice(0, 512 * 1024).text();
      setText(value + (blob.size > 512 * 1024 ? '\n\n[Preview shortened. Download to read the complete file.]' : ''));
    }).catch(error => { if (error.name !== 'AbortError') setError(error.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [resource._id, resource.mimeType]);
  if (resource.mimeType === 'text/plain') return loading ? <Loading /> : error ? <Alert>{error}</Alert> : <TechnicalText text={text} language={resource.language} />;
  if (resource.mimeType.startsWith('image/')) return <div className="image-preview"><img src={fileUrl(resource._id)} alt={resource.title} onError={() => setError('Image preview unavailable. Try downloading the file.')} /><Alert>{error}</Alert></div>;
  return <><iframe className="pdf-preview" title={`Preview of ${resource.title}`} src={fileUrl(resource._id)} /><p className="small text-secondary p-3 mb-0">If your browser does not show PDF previews, <a href={fileUrl(resource._id)} target="_blank" rel="noreferrer">open the PDF in a new tab</a> or download it.</p></>;
}

function StudySuite({ resource, id }) {
  const [tab, setTab] = useState('quiz');
  const [quiz, setQuiz] = useState(null);
  const [notes, setNotes] = useState(null);
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const score = useMemo(() => quiz?.reduce((sum, item, index) => sum + (answers[index] === item.correctIndex ? 1 : 0), 0) || 0, [quiz, answers]);

  async function load(kind, regenerate = false) {
    setBusy(true); setError('');
    try {
      const result = await api(`/resources/${id}/${kind === 'quiz' ? 'generate-quiz' : 'summarize'}`, { method: 'POST', body: { regenerate } });
      if (kind === 'quiz') { setQuiz(result.quiz); setAnswers({}); setSubmitted(false); }
      else setNotes(result.notes);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  async function send(raw = message) {
    const value = raw.trim();
    if (!value || busy) return;
    const history = messages.slice(-8);
    setMessages(current => [...current, { role: 'user', content: value }]); setMessage(''); setBusy(true); setError('');
    try {
      const result = await api(`/resources/${id}/ask`, { method: 'POST', body: { message: value, history } });
      setMessages(current => [...current, { role: 'assistant', content: result.answer }]);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  const copyNotes = async () => {
    const value = [`${resource.title}\n\n${notes.overview}`, 'Key concepts:', ...notes.keyConcepts.map(item => `• ${item}`), 'Likely exam questions:', ...notes.likelyExamQuestions.map((item, index) => `${index + 1}. ${item}`)].join('\n');
    try { await navigator.clipboard.writeText(value); setError('Revision notes copied to clipboard.'); }
    catch { setError('Clipboard access is unavailable in this browser.'); }
  };

  return <section className="panel mt-4 study-suite">
    <span className="eyebrow">YOUR AI STUDY SUITE</span><h2 className="h4 mt-2">Study smarter with this resource</h2>
    <div className="study-tabs" role="tablist" aria-label="AI study tools">
      <button className={tab === 'quiz' ? 'active' : ''} role="tab" aria-selected={tab === 'quiz'} onClick={() => setTab('quiz')}>Practice Quiz</button>
      <button className={tab === 'notes' ? 'active' : ''} role="tab" aria-selected={tab === 'notes'} onClick={() => setTab('notes')}>AI Study Notes</button>
    </div>
    <Alert type={error.includes('copied') ? 'success' : 'danger'}>{error}</Alert>
    {tab === 'quiz' && <div className="study-content">
      {busy && !quiz ? <div className="study-skeleton" aria-label="Generating quiz"><span /><span /><span /></div> : quiz ? <>
        {quiz.map((item, index) => <fieldset className="quiz-question" key={`${index}-${item.question}`}><legend>{index + 1}. {item.question}</legend>{item.options.map((option, optionIndex) => <label className={`quiz-option ${submitted && optionIndex === item.correctIndex ? 'is-correct' : submitted && answers[index] === optionIndex ? 'is-wrong' : ''}`} key={optionIndex}><input type="radio" name={`quiz-${index}`} checked={answers[index] === optionIndex} disabled={submitted} onChange={() => setAnswers(current => ({ ...current, [index]: optionIndex }))} /> {option}</label>)}{submitted && <p className="quiz-explanation">{item.explanation}</p>}</fieldset>)}
        {submitted && <p className="score-summary" role="status">Your score: {score} / {quiz.length}</p>}
        <div className="d-flex gap-2 flex-wrap">{!submitted && <button className="btn btn-primary" disabled={Object.keys(answers).length !== quiz.length} onClick={() => setSubmitted(true)}>Submit answers</button>}<button className="btn btn-outline-primary" disabled={busy} onClick={() => load('quiz', true)}>Regenerate Quiz</button>{submitted && <button className="btn btn-outline-secondary" onClick={() => { setAnswers({}); setSubmitted(false); }}>Try again</button>}</div>
      </> : !busy && <><p className="text-secondary">Generate a quiz based on the material in this resource.</p><button className="btn btn-primary" onClick={() => load('quiz')}>Generate Practice Quiz</button></>}
    </div>}
    {tab === 'notes' && <div className="study-content">
      {busy && !notes ? <div className="study-skeleton" aria-label="Generating notes"><span /><span /><span /></div> : notes ? <><div className="study-card"><h3>Overview</h3><p>{notes.overview}</p></div><div className="study-card"><h3>Key concepts</h3><ul>{notes.keyConcepts.map((item, index) => <li key={index}>{item}</li>)}</ul></div><div className="study-card"><h3>Likely exam questions</h3><ol>{notes.likelyExamQuestions.map((item, index) => <li key={index}>{item}</li>)}</ol></div><button className="btn btn-primary" onClick={copyNotes}>Copy Revision Notes</button></> : !busy && <><p className="text-secondary">Build a concise revision sheet with core concepts and likely exam questions.</p><button className="btn btn-primary" onClick={() => load('notes')}>Generate AI Study Notes</button></>}
    </div>}
    <button className="tutor-launcher" onClick={() => setChatOpen(true)}><Icon name="chat-dots" /> Ask AI Tutor</button>
    {chatOpen && <div className="tutor-backdrop" onClick={() => setChatOpen(false)}><section className="tutor-drawer" role="dialog" aria-modal="true" aria-label={`Ask AI Tutor about ${resource.title}`} onClick={event => event.stopPropagation()}>
      <div className="tutor-header"><div><span className="eyebrow">EXAMPREP AI</span><h2 className="h5 mb-0 mt-1">Ask AI Tutor</h2></div><button className="btn btn-sm btn-outline-secondary" aria-label="Close tutor" onClick={() => setChatOpen(false)}>×</button></div>
      <div className="tutor-chips">{['Explain in simple terms', 'Give a real-world example', 'Key takeaways'].map(chip => <button key={chip} className="btn btn-sm btn-outline-secondary" disabled={busy} onClick={() => send(chip)}>{chip}</button>)}</div>
      <div className="tutor-messages" aria-live="polite">{messages.length === 0 && <p className="text-secondary small">Ask a question about <strong>{resource.title}</strong>.</p>}{messages.map((item, index) => <div key={index} className={`tutor-message ${item.role}`}><span>{item.role === 'assistant' ? 'Tutor' : 'You'}</span><p>{item.content}</p></div>)}{busy && <p className="text-secondary small">Tutor is thinking…</p>}</div>
      <Alert>{error && !error.includes('copied') ? error : ''}</Alert><form className="tutor-form" onSubmit={event => { event.preventDefault(); send(); }}><textarea className="form-control" aria-label="Your question" rows="2" maxLength="1200" value={message} onChange={event => setMessage(event.target.value)} placeholder="Ask a question…" /><button className="btn btn-primary mt-2" disabled={busy || !message.trim()}>Send <Icon name="arrow-up" /></button></form>
    </section></div>}
  </section>;
}

export default function ResourceDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { state } = useLocation();
  const { data, setData, loading, error } = useRemote(`/resources/${id}`);
  const [busy, setBusy] = useState(false);
  const [ratingError, setRatingError] = useState('');
  const [notice, setNotice] = useState('');
  const [feedback, setFeedback] = useState('helpful');
  const [reason, setReason] = useState('');
  async function sendFeedback(event) {
    event.preventDefault(); setBusy(true); setRatingError(''); setNotice('');
    try { const result = await api(`/resources/${id}/feedback`, { method: 'PUT', body: { kind: feedback, reason } }); setNotice(result.message); }
    catch (error) { setRatingError(error.message); } finally { setBusy(false); }
  }
  async function rate(stars) {
    setBusy(true); setRatingError(''); setNotice('');
    try { const result = await api(`/resources/${id}/rating`, { method: 'PUT', body: { stars } }); setData(result); setNotice('Your rating has been saved. You can change it at any time.'); }
    catch (error) { setRatingError(error.message); } finally { setBusy(false); }
  }
  if (loading) return <Loading />;
  if (error) return <><Alert>{error}</Alert><Link to="/">Back to library</Link></>;
  const resource = data.resource;
  const canPreview = resource.status === 'approved' || user.role === 'Admin';
  return <><Link to="/" className="back-link"><Icon name="arrow-left" /> Resource library</Link>
    {state?.uploaded && <Alert type="success">Your resource was submitted. An Admin will review it before it appears in the library.</Alert>}
    {resource.status === 'rejected' && resource.uploader?._id === user.id && ['Contributor', 'Admin'].includes(user.role) && <div className="mb-4"><Link className="btn btn-primary" to={`/resources/${id}/edit`}><Icon name="pencil" /> Revise and resubmit</Link></div>}
    <div className="page-heading detail-heading"><div><div className="d-flex gap-2 mb-3"><span className="clo-tag">{resource.subject?.code}</span><Status status={resource.status} /></div><h1>{resource.title}</h1><p>Shared by {resource.uploader?.name} <span className="mx-2">·</span> {new Date(resource.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}</p></div>{canPreview && <a className="btn btn-primary" href={fileUrl(id, true)}><Icon name="download" /> Download {typeLabel(resource)}</a>}</div>
    <div className="row g-4"><section className="col-lg-8"><div className="preview-panel"><div className="preview-heading"><span><Icon name="file-earmark" /> {resource.originalName}</span><span>{sizeLabel(resource.size)}</span></div>{canPreview ? <Preview key={resource._id} resource={resource} /> : <div className="empty-state"><Icon name="hourglass-split" className="fs-2" /><h3 className="mt-3">{resource.status === 'pending' ? 'Waiting for a fresh pair of eyes' : 'This resource needs another look'}</h3><p className="text-secondary mb-0">Files become available to students after Admin approval.</p></div>}</div></section>
      <aside className="col-lg-4"><section className="panel mb-4"><span className="eyebrow">ABOUT THIS RESOURCE</span><h2 className="h5 mt-2">Made for your study session</h2><p className="preserve-lines">{resource.description || 'No description was added.'}</p><dl className="resource-facts"><dt>Subject</dt><dd>{resource.subject?.name}</dd><dt>Learning outcome</dt><dd>{resource.cloInfo?.code} · {resource.cloInfo?.description}</dd><dt>Format</dt><dd>{typeLabel(resource)} · {sizeLabel(resource.size)}</dd></dl>{resource.rejectionReason && <Alert type="warning"><strong>Review feedback:</strong> {resource.rejectionReason}</Alert>}</section>
      <section className="panel"><span className="eyebrow">PEER PERSPECTIVES</span><h2 className="h5 mt-2">Was this useful?</h2><p className="text-secondary small"><Icon name="star-fill" className="star-color" /> {resource.ratingCount ? `${resource.averageRating.toFixed(1)} out of 5 · ${resource.ratingCount} rating${resource.ratingCount === 1 ? '' : 's'}` : 'Be the first to rate this resource.'}</p>
        {resource.status === 'approved' && user.role !== 'Admin' ? <><div className="rating-buttons" role="group" aria-label="Rate this resource">{[1, 2, 3, 4, 5].map(stars => <button key={stars} className={stars <= resource.myRating ? 'selected' : ''} disabled={busy} aria-label={`Rate ${stars} star${stars === 1 ? '' : 's'}`} aria-pressed={stars === resource.myRating} onClick={() => rate(stars)}><Icon name={stars <= resource.myRating ? 'star-fill' : 'star'} /></button>)}</div><p className="small text-secondary">{resource.myRating ? `Your rating: ${resource.myRating}/5. Choose another star to update it.` : 'Choose a star. One rating per student.'}</p><Alert>{ratingError}</Alert><Alert type="success">{notice}</Alert></> : <p className="small text-secondary mb-0">{user.role === 'Admin' ? 'Ratings are submitted by Viewers and Contributors.' : 'Ratings open after approval.'}</p>}
        {resource.status === 'approved' && user.role !== 'Admin' && <form className="mt-4 border-top pt-3" onSubmit={sendFeedback}><label className="form-label" htmlFor="resource-feedback">Peer feedback</label><select id="resource-feedback" className="form-select mb-2" value={feedback} onChange={event => setFeedback(event.target.value)}><option value="helpful">Helpful</option><option value="inaccurate">Report inaccurate content</option><option value="outdated">Report outdated content</option></select>{feedback !== 'helpful' && <><label className="form-label" htmlFor="report-reason">What needs attention?</label><textarea id="report-reason" className="form-control mb-2" required minLength={3} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></>}<button className="btn btn-outline-primary" disabled={busy}>Send feedback</button><p className="form-text">One feedback entry per account. A new submission replaces your previous feedback. Reports go to the admin review queue.</p></form>}
      </section>{resource.recommended && <Alert type="success">Recommended by faculty</Alert>}</aside></div>
    {canPreview && <StudySuite resource={resource} id={id} />}
  </>;
}
