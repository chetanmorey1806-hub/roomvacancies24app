import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button, MenuItem, Skeleton, TextField } from '@mui/material';
import { ArrowLeft, MessagesSquare } from 'lucide-react';
import { Confirm, Empty, Failed, FormError } from '../../components/Feedback';
import { Field } from '../../components/Fields';
import Person from '../../components/Person';
import ReportDialog from '../../components/ReportDialog';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { useLoad } from '../../hooks/useLoad';
import { Loading } from '../../layouts/SiteLayout';
import { api } from '../../services/api';
import { messageTime } from '../chat/ChatList';

const Head = ({ p }) => <div className="flex items-center gap-3"><Person name={p.author.name} photo={p.author.photo} size={38} /><div className="min-w-0"><p className="font-semibold wrap-anywhere" translate="no">{p.author.id ? <Link to={`/students/${p.author.id}`} className="relative z-10 hover:underline">{p.author.name}</Link> : p.author.name}</p><p className="text-sm text-muted">{messageTime(p.createdAt)}{p.city && `, ${p.city}`}</p></div></div>;
const Verify = ({ children }) => { const { user } = useApp(); return user.emailVerified ? children : <p className="rounded-xl bg-sky p-3"><Link to="/verify-email" state={{ from: window.location.pathname }} className="link">Verify your email</Link> to write here.</p>; };

export function Community() {
  const { options, user } = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const city = params.get('city') ?? '';
  const page = Number(params.get('page')) || 1;
  const { data, error, reload } = useLoad(() => api.posts(city, page), [city, page]);
  const { control, send, failure, busy } = useApiForm({ defaultValues: { body: '' } });
  const cities = [...new Set([...options.cities.map((c) => c.name), ...(user.city ? [user.city] : [])])].sort();
  const go = (next) => setParams(Object.fromEntries(Object.entries({ city, ...next }).filter(([, v]) => v)), { replace: false });
  return (
    <div className="wrap max-w-3xl py-8"><h1 className="mb-1">Community</h1><p className="mb-6 text-muted">Ask other students about areas, mess, travel and moving. To list a room, use <Link to="/post" className="link">Post Vacancy</Link>.</p>
      <Verify><form noValidate onSubmit={send(async (v) => { navigate(`/community/${(await api.addPost({ ...v, city: city || user.city })).id}`); })} className="panel mb-7 grid gap-3"><Field control={control} name="body" label="Ask a question" multiline minRows={2} rules={{ validate: (v) => v.trim().length >= 10 || 'Write at least 10 characters.' }} slotProps={{ htmlInput: { maxLength: 1500 } }} hint="Do not write phone numbers here. Every student can read this." /><FormError>{failure}</FormError><Button type="submit" variant="contained" loading={busy} sx={{ justifySelf: 'start' }}>Post question</Button></form></Verify>
      <TextField select size="small" label="City" value={cities.includes(city) ? city : ''} onChange={(e) => go({ city: e.target.value })} sx={{ mb: 3, maxWidth: 260 }}><MenuItem value="">All cities</MenuItem>{cities.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField>
      {error ? <Failed error={error} onRetry={reload} /> : !data ? <Skeleton variant="rounded" height={200} /> : data.items.length ? <><ul className="grid gap-4">{data.items.map((p) => <li key={p.id} className="panel relative hover:shadow-lg"><Head p={p} /><p className="my-3 line-clamp-4 whitespace-pre-wrap wrap-anywhere" translate="no">{p.body}</p><Link to={`/community/${p.id}`} className="link after:absolute after:inset-0">{p.replies === 0 ? 'Answer' : p.replies === 1 ? '1 answer' : `${p.replies} answers`}</Link></li>)}</ul>
        <div className="mt-6 flex justify-center gap-3">{page > 1 && <Button variant="outlined" onClick={() => go({ page: page - 1 > 1 ? String(page - 1) : '' })}>Newer</Button>}{data.more && <Button variant="outlined" onClick={() => go({ page: String(page + 1) })}>Older</Button>}</div></>
        : <Empty icon={MessagesSquare} title="No questions here yet">Be the first to ask.</Empty>}
    </div>
  );
}

export function Post() {
  const { id } = useParams();
  const { notify } = useApp();
  const navigate = useNavigate();
  const { data, error, reload } = useLoad(() => api.post(id), [id]);
  const { control, send, reset, failure, busy } = useApiForm({ defaultValues: { body: '' } });
  const [reporting, setReporting] = useState(null);
  const [deleting, setDeleting] = useState(null);
  if (error) return <div className="wrap max-w-3xl py-8"><Failed error={error} onRetry={error.status === 404 ? undefined : reload} /></div>;
  if (!data) return <Loading />;
  const remove = async () => { try { await api.deletePost(deleting); notify('Deleted'); if (deleting === data.post.id) navigate('/community', { replace: true }); else reload(); setDeleting(null); } catch (err) { notify(err.message, 'error'); } };
  const Act = ({ p }) => <button type="button" onClick={() => (p.mine ? setDeleting(p.id) : setReporting({ type: 'post', id: p.id }))} className="mt-2 cursor-pointer text-sm text-muted underline">{p.mine ? 'Delete' : 'Report'}</button>;
  return (
    <div className="wrap max-w-3xl py-6"><Button component={Link} to="/community" startIcon={<ArrowLeft size={19} />} sx={{ mb: 2 }}>Community</Button>
      <article className="panel mb-6"><Head p={data.post} /><h1 className="mt-4 text-xl font-semibold tracking-normal whitespace-pre-wrap wrap-anywhere" translate="no">{data.post.body}</h1><Act p={data.post} /></article>
      <ul className="mb-6 grid gap-4">{data.replies.map((r) => <li key={r.id} className="panel"><Head p={r} /><p className="mt-3 whitespace-pre-wrap wrap-anywhere" translate="no">{r.body}</p><Act p={r} /></li>)}</ul>
      <Verify><form noValidate onSubmit={send(async (v) => { await api.reply(id, v); reset(); reload(); })} className="panel grid gap-3"><Field control={control} name="body" label="Your answer" required multiline minRows={2} slotProps={{ htmlInput: { maxLength: 1500 } }} /><FormError>{failure}</FormError><Button type="submit" variant="contained" loading={busy} sx={{ justifySelf: 'start' }}>Send answer</Button></form></Verify>
      {reporting && <ReportDialog target={reporting} onClose={() => setReporting(null)} />}<Confirm open={Boolean(deleting)} title="Delete this?" confirm="Delete" danger onConfirm={remove} onClose={() => setDeleting(null)}>Other students will no longer see it.</Confirm>
    </div>
  );
}
