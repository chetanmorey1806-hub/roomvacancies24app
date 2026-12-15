import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, FormControlLabel, IconButton, Pagination, Skeleton, Switch } from '@mui/material';
import { BadgeCheck, Bell, CalendarCheck, Heart, House, Megaphone, MessageCircle, Star, Trash2, Users, Wallet } from 'lucide-react';
import { Empty, Failed } from '../../components/Feedback';
import { useApp } from '../../context/AppContext';
import { useLive, useLiveEvent } from '../../context/LiveContext';
import { useLoad } from '../../hooks/useLoad';
import { api } from '../../services/api';
import { messageTime } from '../chat/ChatList';

const iconFor = (type) => (type === 'message' ? MessageCircle : type === 'new_room' ? House : type === 'saved_room' ? Heart : type.startsWith('roommate') ? Users : type.startsWith('visit') ? CalendarCheck : type === 'expense' ? Wallet : type === 'announcement' ? Megaphone : type === 'verification' ? BadgeCheck : type === 'review' ? Star : type.startsWith('listing') ? House : Bell);

export default function Notifications() {
  const { notify } = useApp();
  const { counts, refreshCounts } = useLive();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const { data, error, reload, setData } = useLoad(() => api.notifications(page), [page]);
  useLiveEvent('notification', reload);
  const attempt = async (work) => { try { await work(); refreshCounts(); } catch (err) { notify(err.message, 'error'); } };
  const open = (n) => { if (!n.read) attempt(async () => { await api.readNotification(n.id); setData((d) => ({ ...d, items: d.items.map((i) => (i.id === n.id ? { ...i, read: true } : i)) })); }); if (n.link) navigate(n.link); };
  const remove = (n) => attempt(async () => { await api.deleteNotification(n.id); reload(); });
  const readAll = () => attempt(async () => { await api.readAllNotifications(); reload(); });
  const setEmail = (on) => attempt(async () => { await api.notificationSettings(on); setData((d) => ({ ...d, emailNotifications: on })); notify(on ? 'Emails are on' : 'Emails are off'); });
  return (
    <div className="wrap max-w-3xl py-8"><div className="mb-5 flex items-center justify-between gap-3"><h1>Notifications</h1>{counts.notifications > 0 && <Button onClick={readAll}>Mark all as read</Button>}</div>
      {error ? <Failed error={error} onRetry={reload} /> : !data ? <Skeleton variant="rounded" height={240} /> : <>
        {data.items.length ? <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card shadow-card">{data.items.map((n) => { const Icon = iconFor(n.type); return (
          <li key={n.id} className={`flex items-start ${n.read ? '' : 'bg-sky'}`}><button type="button" onClick={() => open(n)} className="flex min-w-0 flex-1 cursor-pointer gap-3 p-4 text-left hover:bg-page"><Icon size={22} className="mt-0.5 shrink-0 text-primary" /><span className="min-w-0"><span className={`block wrap-anywhere ${n.read ? '' : 'font-bold'}`}>{n.title}{!n.read && <span className="sr-only"> (unread)</span>}</span>{n.body && <span className="block text-muted wrap-anywhere">{n.body}</span>}<span className="text-sm text-muted">{messageTime(n.createdAt)}</span></span></button>
            <IconButton onClick={() => remove(n)} aria-label={`Delete notification: ${n.title}`} sx={{ m: 1 }}><Trash2 size={19} /></IconButton></li>); })}</ul>
          : <Empty icon={Bell} title="Nothing new">Requests, visits, messages and changes to saved rooms appear here.</Empty>}
        {data.pages > 1 && <Pagination className="mt-6 flex justify-center" count={data.pages} page={page} color="primary" onChange={(e, p) => setPage(p)} />}
        <div className="panel mt-6"><FormControlLabel control={<Switch checked={data.emailNotifications} onChange={(e) => setEmail(e.target.checked)} />} label="Also send these by email" /><p className="text-sm text-muted">New-room alerts are shown only here.</p></div></>}
    </div>
  );
}
