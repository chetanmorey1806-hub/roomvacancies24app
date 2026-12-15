import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Chip, Skeleton } from '@mui/material';
import { Star } from 'lucide-react';
import { Confirm, Empty, Failed } from '../../components/Feedback';
import { Stars } from '../../components/Reviews';
import { useApp } from '../../context/AppContext';
import { useLoad } from '../../hooks/useLoad';
import { api } from '../../services/api';
import { shortDate } from '../../utils/labels';

const STATUS = { pending: ['Being checked', 'warning'], approved: ['Published', 'success'], rejected: ['Not published', 'error'] };
export default function MyReviews() {
  const { notify } = useApp();
  const { data, error, reload } = useLoad(api.myReviews);
  const [deleting, setDeleting] = useState(null);
  const remove = async () => { try { await api.deleteReview(deleting.id); notify('Review deleted'); setDeleting(null); reload(); } catch (err) { notify(err.message, 'error'); } };
  return (
    <div className="wrap max-w-3xl py-8"><h1 className="mb-6">My reviews</h1>
      {error ? <Failed error={error} onRetry={reload} /> : !data ? <Skeleton variant="rounded" height={160} /> : data.items.length ? <ul className="grid gap-4">{data.items.map((r) => (
        <li key={r.id} className="panel"><div className="flex items-start justify-between gap-3"><h2 className="text-lg wrap-anywhere" translate="no">{r.about.link ? <Link to={r.about.link} className="hover:underline">{r.about.name}</Link> : r.about.name}</h2><Chip size="small" label={STATUS[r.status][0]} color={STATUS[r.status][1]} /></div>
          <p className="my-1 flex items-center gap-2"><Stars value={r.rating} /><span className="text-sm text-muted">{shortDate(r.createdAt)}</span></p><p className="whitespace-pre-wrap wrap-anywhere" translate="no">{r.body}</p>{r.note && <p className="mt-2 rounded-xl bg-page p-3">Reason: <span translate="no">{r.note}</span></p>}<Button size="small" color="error" onClick={() => setDeleting(r)} sx={{ mt: 1, ml: -1 }}>Delete</Button></li>))}</ul>
        : <Empty icon={Star} title="No reviews yet" action={<Button component={Link} to="/requests?tab=sent" variant="contained">My visits</Button>}>After you visit a room, open it to write a review.</Empty>}
      <Confirm open={Boolean(deleting)} title="Delete this review?" confirm="Delete" danger onConfirm={remove} onClose={() => setDeleting(null)}>You can write a new one later.</Confirm>
    </div>
  );
}
