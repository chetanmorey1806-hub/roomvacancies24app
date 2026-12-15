import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, FormHelperText, Rating, Skeleton } from '@mui/material';
import { Controller } from 'react-hook-form';
import { useApp } from '../context/AppContext';
import { useApiForm } from '../hooks/useApiForm';
import { useLoad } from '../hooks/useLoad';
import { api } from '../services/api';
import { shortDate } from '../utils/labels';
import { FormError } from './Feedback';
import { Field } from './Fields';
import Person from './Person';
import ReportDialog from './ReportDialog';

export const Stars = ({ value, size = 'small' }) => <Rating value={value} precision={0.1} readOnly size={size} />;
export const RatingLine = ({ rating }) => (rating?.count ? <span className="inline-flex items-center gap-1.5 text-sm"><Stars value={rating.average} /><strong>{rating.average}</strong><span className="text-muted">({rating.count})</span></span> : null);

function ReviewForm({ type, id, onSent }) {
  const { notify } = useApp();
  const { control, send, failure, busy } = useApiForm({ defaultValues: { rating: null, body: '' } });
  return (
    <form noValidate onSubmit={send(async (v) => { await api.sendReview({ type, id, ...v }); notify('Thank you. Your review appears after we check it.'); onSent(); })} className="mb-5 grid gap-4 rounded-xl bg-sky p-4">
      <Controller control={control} name="rating" rules={{ validate: (v) => Boolean(v) || 'Choose a rating.' }} render={({ field: { value, onChange, name }, fieldState: { error } }) => (
        <div><p className="font-semibold">Your rating</p><Rating name={name} value={value} onChange={(e, v) => onChange(v)} size="large" />{error && <FormHelperText error>{error.message}</FormHelperText>}</div>)} />
      <Field control={control} name="body" label="Your review" multiline minRows={3} rules={{ validate: (v) => v.trim().length >= 10 || 'Write at least 10 characters.' }} slotProps={{ htmlInput: { maxLength: 1000 } }} />
      <FormError>{failure}</FormError><Button type="submit" variant="contained" loading={busy} sx={{ justifySelf: 'start' }}>Send review</Button>
    </form>
  );
}

export default function Reviews({ type, id, className = '' }) {
  const { data, error, reload } = useLoad(() => api.reviews(type, id), [type, id]);
  const [reporting, setReporting] = useState(null);
  if (error) return null; // the page itself already shows what is wrong
  return (
    <section className={`panel ${className}`}><div className="mb-4 flex flex-wrap items-center gap-3"><h2 className="text-xl">Reviews</h2><RatingLine rating={data?.rating} /></div>
      {!data ? <Skeleton height={60} /> : <>
        {data.canReview && <ReviewForm type={type} id={id} onSent={reload} />}
        {data.mine?.status === 'pending' && <p className="mb-4 rounded-xl bg-sky p-3">We are checking your review. <Link to="/reviews" className="link">See it</Link></p>}
        {data.items.length ? <ul className="divide-y divide-line">{data.items.map((r) => (
          <li key={r.id} className="flex gap-3 py-4 first:pt-0"><Person name={r.author.name} photo={r.author.photo} size={40} /><div className="min-w-0 flex-1"><p className="flex flex-wrap items-center gap-x-3"><strong className="wrap-anywhere" translate="no">{r.author.name}</strong><Stars value={r.rating} /><span className="text-sm text-muted">{shortDate(r.createdAt)}</span></p><p className="mt-1 whitespace-pre-wrap wrap-anywhere" translate="no">{r.body}</p>{!r.mine && <button type="button" onClick={() => setReporting({ type: 'review', id: r.id })} className="mt-1 cursor-pointer text-sm text-muted underline">Report</button>}</div></li>))}</ul>
          : <p className="text-muted">{type === 'listing' ? 'No reviews yet. Students can review a room after they visit it.' : 'No reviews yet. Students can review each other after a room visit.'}</p>}
      </>}
      {reporting && <ReportDialog target={reporting} onClose={() => setReporting(null)} />}
    </section>
  );
}
