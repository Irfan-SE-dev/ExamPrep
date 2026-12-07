import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, useRemote } from '../context';
import { Alert, Empty, Icon, Loading, Pagination, ResourceCard } from '../components';

export default function Library() {
  const { user } = useAuth();
  const subjects = useRemote('/subjects');
  const [keyword, setKeyword] = useState('');
  const [q, setQ] = useState('');
  const [subject, setSubject] = useState('');
  const [clo, setClo] = useState('');
  const [page, setPage] = useState(1);
  const [type, setType] = useState('');
  const [extra, setExtra] = useState({ category: '', from: '', to: '', minRating: '', sort: 'newest' });
  const changeExtra = event => { setExtra({ ...extra, [event.target.name]: event.target.value }); setPage(1); };
  const query = new URLSearchParams({ q, subject, clo, type, ...extra, page: String(page) });
  const resources = useRemote(`/resources?${query}`);
  const selected = subjects.data?.subjects.find(row => row._id === subject);
  const filtered = Boolean(q || subject || clo || type || extra.category || extra.from || extra.to || extra.minRating || extra.sort !== 'newest');
  const reset = () => { setKeyword(''); setQ(''); setSubject(''); setClo(''); setType(''); setExtra({ category: '', from: '', to: '', minRating: '', sort: 'newest' }); setPage(1); };
  return <>
    <div className="page-kicker"><span className="live-dot" /> A SHARED SPACE FOR BETTER PREPARATION</div>
    <section className="library-hero">
      <div><h1>Your next breakthrough<br />starts with a <em>good resource.</em></h1><p>Discover notes, past papers, and study guides.<br className="d-none d-md-block" /> Aligned to your CLOs. Reviewed by faculty. Shared by peers.</p>
        {['Contributor', 'Admin'].includes(user.role) ? <Link className="btn btn-primary" to="/upload"><Icon name="plus-lg" /> Share a resource</Link> : <span className="hero-note"><Icon name="bookmark-check" /> Your study library, all in one place</span>}
      </div>
      <div className="hero-illustration" aria-hidden="true"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><span className="spark spark-one">✦</span><span className="spark spark-two">✦</span><div className="paper paper-back" /><div className="paper paper-front"><span className="paper-label">THE STUDY COLLECTION</span><Icon name="book" /><span className="paper-line long" /><span className="paper-line" /><span className="paper-check"><Icon name="check2" /> Ready for your next chapter</span></div><span className="floating-label"><Icon name="patch-check-fill" /> Faculty reviewed</span></div>
    </section>
    <section className="library-section" aria-labelledby="library-heading">
      <div className="section-heading"><div><span className="eyebrow">A LITTLE HELP FROM YOUR PEERS</span><h2 id="library-heading">Resource library <span className="count-pill">{resources.data?.total ?? '—'}</span></h2></div><span className="small text-secondary d-none d-md-block">Find your focus. Make progress.</span></div>
      <form className="filter-bar" onSubmit={event => { event.preventDefault(); setQ(keyword.trim()); setPage(1); }}>
        <div className="search-input"><Icon name="search" /><input aria-label="Search resources" placeholder="Search titles and descriptions…" value={keyword} maxLength={120} onChange={event => setKeyword(event.target.value)} /></div>
        <select className="form-select" aria-label="Filter by subject" value={subject} disabled={subjects.loading} onChange={event => { setSubject(event.target.value); setClo(''); setPage(1); }}><option value="">All subjects</option>{subjects.data?.subjects.map(row => <option key={row._id} value={row._id}>{row.code} · {row.name}</option>)}</select>
        <select className="form-select" aria-label="Filter by CLO" value={clo} disabled={!subject} onChange={event => { setClo(event.target.value); setPage(1); }}><option value="">All CLOs</option>{selected?.clos.map(row => <option key={row._id} value={row._id}>{row.code} · {row.description}</option>)}</select>
        <select className="form-select" aria-label="Filter by format" value={type} onChange={event => { setType(event.target.value); setPage(1); }}><option value="">All formats</option><option value="pdf">PDF</option><option value="png">PNG</option><option value="jpeg">JPEG</option><option value="txt">TXT</option></select>
        <button className="btn btn-primary" type="submit">Search</button>
      </form>
      <div className="row g-3 mb-3 advanced-filters">
        <div className="col-sm-6 col-lg"><label className="form-label" htmlFor="filter-category">Category</label><select id="filter-category" name="category" value={extra.category} onChange={changeExtra} className="form-select"><option value="">All categories</option><option value="notes">Notes</option><option value="past-paper">Past papers</option><option value="code">Code snippets</option><option value="diagram">Diagrams</option><option value="other">Other</option></select></div>
        <div className="col-sm-6 col-lg"><label className="form-label" htmlFor="filter-from">Uploaded from</label><input id="filter-from" name="from" type="date" value={extra.from} max={extra.to || undefined} onChange={changeExtra} className="form-control" /></div>
        <div className="col-sm-6 col-lg"><label className="form-label" htmlFor="filter-to">Uploaded through</label><input id="filter-to" name="to" type="date" value={extra.to} min={extra.from || undefined} onChange={changeExtra} className="form-control" /></div>
        <div className="col-sm-6 col-lg"><label className="form-label" htmlFor="filter-rating">Minimum rating</label><select id="filter-rating" name="minRating" value={extra.minRating} onChange={changeExtra} className="form-select"><option value="">Any rating</option>{[1,2,3,4,5].map(value => <option key={value} value={value}>{value}+ stars</option>)}</select></div>
        <div className="col-sm-6 col-lg"><label className="form-label" htmlFor="filter-sort">Sort by</label><select id="filter-sort" name="sort" value={extra.sort} onChange={changeExtra} className="form-select"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="rating">Highest rated</option><option value="relevance">Relevance</option></select></div>
      </div>
      <div className="results-meta"><span>{filtered ? 'Filtered resources' : 'All approved resources'} <span className="mx-2">·</span> {({ newest: 'Newest first', oldest: 'Oldest first', rating: 'Highest rated', relevance: 'Relevance' })[extra.sort]}</span>{filtered && <button className="btn btn-link btn-sm p-0" onClick={reset}>Clear filters <Icon name="x" /></button>}</div>
      <Alert>{subjects.error || resources.error}</Alert>
      {resources.error && <button className="btn btn-outline-secondary mb-4" onClick={resources.reload}>Try again</button>}
      {resources.loading ? <Loading /> : !resources.error && (resources.data?.resources.length ? <div className="resource-grid">{resources.data.resources.map(row => <ResourceCard key={row._id} resource={row} />)}</div> : <Empty title={filtered ? 'Nothing matches just yet' : 'The library is ready for its first resource'}>{filtered ? 'Try another keyword or clear your filters.' : 'Approved contributions will appear here once an Admin has reviewed them.'}</Empty>)}
      {resources.data && !resources.loading && <Pagination page={page} pages={resources.data.pages} onChange={setPage} />}
    </section>
    <div className="community-strip"><span className="community-icon"><Icon name="people" /></span><div><strong>Someone’s next breakthrough could start with your notes.</strong><p>Have something useful? An Admin can help you become a Contributor.</p></div><span className="small text-secondary d-none d-lg-block">A little shared knowledge goes a long way. <Icon name="arrow-up-right" /></span></div>
  </>;
}
