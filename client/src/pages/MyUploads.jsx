import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useRemote } from '../context';
import { Alert, Empty, Icon, Loading, Pagination, ResourceCard } from '../components';

export default function MyUploads() {
  const [page, setPage] = useState(1);
  const { data, loading, error } = useRemote(`/resources/mine?page=${page}`);
  return <><div className="page-heading"><div><span className="eyebrow">YOUR CONTRIBUTIONS</span><h1>My uploads</h1><p>Track your resources from submission to the shared library.</p></div><Link to="/upload" className="btn btn-primary"><Icon name="plus-lg" /> Share a resource</Link></div><Alert>{error}</Alert>
    {loading ? <Loading /> : !error && (data?.resources.length ? <div className="resource-grid">{data.resources.map(row => <ResourceCard key={row._id} resource={row} showStatus />)}</div> : <Empty title="Your first contribution starts here">Upload a useful note, paper, or diagram. An Admin will review it before publication.</Empty>)}
    {data && <Pagination page={page} pages={data.pages} onChange={setPage} />}</>;
}
