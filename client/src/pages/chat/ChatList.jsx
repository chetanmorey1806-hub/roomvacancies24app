import { Link } from 'react-router-dom';
import { Button, Skeleton } from '@mui/material';
import { MessagesSquare } from 'lucide-react';
import { Empty, Failed } from '../../components/Feedback';
import Person from '../../components/Person';
import { useLiveEvent } from '../../context/LiveContext';
import { useLoad } from '../../hooks/useLoad';
import { api } from '../../services/api';

export const messageTime = (value) => {
  const d = new Date(value);
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

export default function ChatList() {
  const { data, error, reload, setData } = useLoad(api.conversations);
  useLiveEvent('message', reload);
  useLiveEvent('connect', reload);
  useLiveEvent('presence', ({ userId, online }) => setData((d) => d && { items: d.items.map((c) => (c.partner.id === userId ? { ...c, partner: { ...c.partner, online } } : c)) }));
  return (
    <div className="wrap max-w-3xl py-8"><h1 className="mb-5">Chat</h1>
      {error ? <Failed error={error} onRetry={reload} /> : !data ? <Skeleton variant="rounded" height={220} /> : data.items.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card shadow-card">{data.items.map((c) => (
          <li key={c.id}><Link to={`/chat/${c.id}`} className="flex items-center gap-3 p-4 hover:bg-page"><Person name={c.partner.name} photo={c.partner.photo} online={c.partner.online} size={48} />
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.partner.name}</span><span className={`block truncate ${c.unread ? 'font-semibold' : 'text-muted'}`}>{c.last.fromMe && 'You: '}{c.last.body}</span></span>
            <span className="grid shrink-0 justify-items-end gap-1 text-sm text-muted">{messageTime(c.last.createdAt)}{c.unread > 0 && <span className="grid h-5.5 min-w-5.5 place-items-center rounded-full bg-primary px-1.5 text-xs font-bold text-white">{c.unread}<span className="sr-only"> unread</span></span>}</span></Link></li>))}</ul>
      ) : <Empty icon={MessagesSquare} title="No chats yet" action={<Button component={Link} to="/rooms" variant="contained">Find a room</Button>}>Open a room and choose Chat, or find a roommate and send a request.</Empty>}
    </div>
  );
}
