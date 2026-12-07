import { Link } from 'react-router-dom';

export function Icon({ name, className = '' }) {
  return <i className={`bi bi-${name} ${className}`} aria-hidden="true" />;
}
export function Alert({ children, type = 'danger' }) {
  return children ? <div className={`alert alert-${type}`} role={type === 'danger' ? 'alert' : 'status'}>{children}</div> : null;
}
export function Loading() {
  return <div className="loading-state" role="status"><span className="spinner-border spinner-border-sm me-2" />Loading your workspace…</div>;
}
export function Empty({ title = 'No resources yet', children, icon = 'collection' }) {
  return <div className="empty-state"><div className="empty-icon"><Icon name={icon} /></div><h3>{title}</h3><p className="text-secondary mb-0">{children}</p></div>;
}
export function Status({ status }) {
  return <span className={`status-badge status-${status}`}>{status === 'approved' ? 'Approved' : status === 'pending' ? 'Pending review' : 'Rejected'}</span>;
}
export function Pagination({ page, pages, onChange }) {
  if (pages < 2) return null;
  return <nav aria-label="Results pages" className="pagination-bar">
    <button className="btn btn-outline-secondary btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
    <span className="small text-secondary">Page {page} of {pages}</span>
    <button className="btn btn-outline-secondary btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button>
  </nav>;
}
export const sizeLabel = bytes => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
export const typeLabel = resource => resource.mimeType === 'application/pdf' ? 'PDF' : resource.mimeType === 'text/plain' ? 'TXT' : resource.mimeType === 'image/png' ? 'PNG' : 'JPEG';
export function ResourceCard({ resource, showStatus = false }) {
  const type = typeLabel(resource);
  return <article className="resource-card">
    <div className={`resource-cover cover-${type.toLowerCase()}`}>
      <span className="file-type"><Icon name={type === 'PDF' ? 'file-earmark-pdf' : type === 'TXT' ? 'file-earmark-text' : 'file-earmark-image'} /> {type}</span>
      <Icon name={type === 'PDF' ? 'journal-text' : type === 'TXT' ? 'text-paragraph' : 'image'} className="cover-symbol" />
      <span className="cover-subject">{resource.subject?.code || 'Study resource'}</span>
    </div>
    <div className="resource-body">
      <div className="d-flex gap-2 flex-wrap mb-3"><span className="clo-tag">{resource.cloInfo?.code || 'CLO'}</span>{showStatus && <Status status={resource.status} />}</div>
      <h3><Link className="resource-title" to={`/resources/${resource._id}`}>{resource.title}</Link></h3>
      <p className="resource-description">{resource.description || 'A shared resource for your next study session.'}</p>
      <div className="resource-author"><Icon name="person-circle" /> {resource.uploader?.name || 'Contributor'}</div>
    </div>
    <div className="resource-footer"><span><Icon name="star-fill" className="star-color" /> {resource.ratingCount ? `${resource.averageRating.toFixed(1)} (${resource.ratingCount})` : 'No ratings yet'}</span><span>{sizeLabel(resource.size)} <span className="mx-1">·</span> <Link to={`/resources/${resource._id}`} aria-label={`View ${resource.title}`}><Icon name="arrow-up-right" /></Link></span></div>
  </article>;
}
