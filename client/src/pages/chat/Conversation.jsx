import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button, IconButton, Menu, MenuItem } from '@mui/material';
import { ArrowLeft, Check, CheckCheck, EllipsisVertical, ImagePlus, SendHorizontal, X } from 'lucide-react';
import { Confirm, Failed } from '../../components/Feedback';
import ReportDialog from '../../components/ReportDialog';
import Person from '../../components/Person';
import { useApp } from '../../context/AppContext';
import { useLive, useLiveEvent } from '../../context/LiveContext';
import { Loading } from '../../layouts/SiteLayout';
import { api } from '../../services/api';
import { shrinkPhoto } from '../../utils/shrink';
import { messageTime } from './ChatList';

const merge = (a, b) => [...new Map([...a, ...b].map((m) => [m.id, m])).values()].sort((x, y) => x.id - y.id);

// Chat photos need the login token, so they are fetched and shown from memory.
function Photo({ messageId, onLoad }) {
  const [src, setSrc] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let url;
    let gone = false;
    api.chatImage(messageId).then((blob) => { if (!gone) { url = URL.createObjectURL(blob); setSrc(url); } }, () => setFailed(true));
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [messageId]);
  if (failed) return <span className="block p-2">Photo could not load</span>;
  return src ? <a href={src} target="_blank" rel="noopener" aria-label="Open photo"><img src={src} alt="Shared in chat" onLoad={onLoad} className="max-h-72 w-auto rounded-xl" /></a> : <span className="block h-40 w-52 rounded-xl bg-sky" />;
}

export default function Conversation() {
  const { id } = useParams();
  return <Chat key={id} id={id} />;
}

function Chat({ id }) {
  const { user, notify } = useApp();
  const { socket, refreshCounts } = useLive();
  const [chat, setChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState(null);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState(null);
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [menu, setMenu] = useState(null);
  const [blocking, setBlocking] = useState(false);
  const [reporting, setReporting] = useState(null);
  const box = useRef(null);
  const atEnd = useRef(true);
  const typingTimer = useRef();
  const readTimer = useRef();
  const lastTyping = useRef(0);

  const markRead = () => { clearTimeout(readTimer.current); readTimer.current = setTimeout(() => { if (!document.hidden) api.markChatRead(id).then(refreshCounts, () => {}); }, 300); };
  const load = () => api.messages(id).then((d) => {
    setError(null);
    setChat(d.conversation);
    // After a break in the connection there may be a gap before this page, so start again from it.
    const restart = !messages.length || (d.hasMore && messages.at(-1).id < d.messages[0].id);
    setMessages((old) => (restart ? d.messages : merge(old, d.messages)));
    if (restart) setHasMore(d.hasMore);
    markRead();
  }, setError);
  useEffect(() => {
    load();
    const seen = () => { if (!document.hidden) markRead(); };
    document.addEventListener('visibilitychange', seen);
    return () => { document.removeEventListener('visibilitychange', seen); clearTimeout(typingTimer.current); clearTimeout(readTimer.current); };
  }, []);

  useLiveEvent('connect', load);
  useLiveEvent('message', (m) => { if (m.conversationId !== Number(id)) return; setMessages((old) => merge(old, [m])); if (m.senderId !== user.id) { setTyping(false); markRead(); } });
  useLiveEvent('read', ({ conversationId, messageId }) => { if (conversationId === Number(id)) setChat((c) => c && { ...c, partnerReadId: Math.max(c.partnerReadId, messageId) }); });
  useLiveEvent('typing', ({ conversationId }) => { if (conversationId !== Number(id)) return; setTyping(true); clearTimeout(typingTimer.current); typingTimer.current = setTimeout(() => setTyping(false), 3500); });
  useLiveEvent('presence', ({ userId, online }) => setChat((c) => (c?.partner.id === userId ? { ...c, partner: { ...c.partner, online } } : c)));

  const toEnd = () => { if (atEnd.current && box.current) box.current.scrollTop = box.current.scrollHeight; };
  useLayoutEffect(toEnd, [messages, typing, Boolean(chat)]);

  const older = async () => {
    const el = box.current;
    const height = el.scrollHeight;
    try {
      const d = await api.messages(id, messages[0].id);
      atEnd.current = false;
      setMessages((old) => merge(d.messages, old));
      setHasMore(d.hasMore);
      requestAnimationFrame(() => { el.scrollTop = el.scrollHeight - height; });
    } catch (err) { notify(err.message, 'error'); }
  };
  const clearPhoto = () => { if (photo) URL.revokeObjectURL(photo.src); setPhoto(null); };
  const choosePhoto = async (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (!file) return;
    try { const blob = await shrinkPhoto(file); clearPhoto(); setPhoto({ blob, src: URL.createObjectURL(blob) }); } catch { notify('That photo could not be opened. Use a JPG or PNG.', 'error'); }
  };
  const send = async (e) => {
    e?.preventDefault();
    const body = text.trim();
    if (sending || (!body && !photo)) return;
    setSending(true);
    atEnd.current = true;
    try {
      const { message } = await api.sendMessage(id, body, photo?.blob);
      setMessages((old) => merge(old, [message]));
      setText('');
      clearPhoto();
    } catch (err) {
      notify(err.message, 'error'); // the text stays in the box
      if (err.status === 403) load();
    } finally { setSending(false); }
  };
  const write = (value) => {
    setText(value);
    if (socket && value && Date.now() - lastTyping.current > 2000) { lastTyping.current = Date.now(); socket.emit('typing', Number(id)); }
  };
  const setBlock = async (on) => {
    try { await (on ? api.block(chat.partner.id) : api.unblock(chat.partner.id)); setBlocking(false); notify(on ? 'Student blocked' : 'Student unblocked'); load(); } catch (err) { notify(err.message, 'error'); }
  };

  if (error && !chat) return <div className="wrap py-10"><Failed error={error} onRetry={error.status === 404 ? undefined : load} /></div>;
  if (!chat) return <Loading />;
  const lastMine = messages.findLast((m) => m.senderId === user.id);
  return (
    <div className="mx-auto flex h-[calc(100dvh-69px)] max-w-3xl flex-col bg-card sm:border-x sm:border-line">
      <header className="flex items-center gap-2 border-b border-line p-2 sm:px-4">
        <IconButton component={Link} to="/chat" aria-label="All chats"><ArrowLeft /></IconButton><Person name={chat.partner.name} photo={chat.partner.photo} online={chat.partner.online} />
        <div className="ml-1 min-w-0 flex-1"><h1 className="truncate text-lg font-bold tracking-normal">{chat.partner.name}</h1><p className="truncate text-sm text-muted">{chat.partner.online ? 'Online' : 'Offline'}{chat.listing && <>, about <Link to={`/rooms/${chat.listing.id}`} className="link">{chat.listing.title}</Link></>}</p></div>
        <IconButton onClick={(e) => setMenu(e.currentTarget)} aria-label="Chat options"><EllipsisVertical /></IconButton>
        <Menu anchorEl={menu} open={Boolean(menu)} onClose={() => setMenu(null)}>{!chat.blockedByMe && <MenuItem component={Link} to={`/students/${chat.partner.id}`}>View profile</MenuItem>}<MenuItem onClick={() => { setMenu(null); setReporting({ type: 'user', id: chat.partner.id }); }}>Report student</MenuItem><MenuItem onClick={() => { setMenu(null); if (chat.blockedByMe) setBlock(false); else setBlocking(true); }}>{chat.blockedByMe ? 'Unblock' : 'Block'}</MenuItem></Menu>
      </header>
      <div ref={box} onScroll={(e) => { const el = e.currentTarget; atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; }} className="flex-1 overflow-y-auto bg-page px-3 py-4 sm:px-5">
        {hasMore && <div className="mb-3 text-center"><Button size="small" onClick={older}>Show older messages</Button></div>}
        {messages.length === 0 && <p className="mx-auto mt-10 max-w-sm text-center text-muted">Say hello. Never share an OTP or pay before you have visited the room.</p>}
        <ol className="grid gap-2" aria-live="polite">{messages.map((m) => { const mine = m.senderId === user.id; return (
          <li key={m.id} className={`flex max-w-[82%] flex-col ${mine ? 'items-end justify-self-end' : 'items-start'}`}>
            <div className={`rounded-2xl ${m.hasImage ? 'p-1.5' : 'px-4 py-2.5'} ${mine ? 'rounded-br-md bg-primary text-white' : 'rounded-bl-md bg-card shadow-card'}`}>{m.hasImage && <Photo messageId={m.id} onLoad={toEnd} />}{m.deleted ? <em>Message removed</em> : m.body && <p translate="no" className={`whitespace-pre-wrap wrap-anywhere ${m.hasImage ? 'px-2 pt-1.5 pb-1' : ''}`}>{m.body}</p>}</div>
            <span className="mt-0.5 flex items-center gap-1 px-1 text-xs text-muted">{messageTime(m.createdAt)}{!mine && !m.deleted && <button type="button" onClick={() => setReporting({ type: 'message', id: m.id })} className="ml-1 cursor-pointer underline">Report</button>}{mine && m === lastMine && (chat.partnerReadId >= m.id ? <><CheckCheck size={15} className="text-primary" />Read</> : <><Check size={15} />Sent</>)}</span></li>); })}</ol>
        {typing && <p className="mt-2 text-sm text-muted" role="status">{chat.partner.name} is typing…</p>}
      </div>
      {chat.canSend ? (
        <form onSubmit={send} className="border-t border-line p-2 pb-[max(.5rem,env(safe-area-inset-bottom))] sm:p-3">
          {photo && <div className="relative mb-2 inline-block"><img src={photo.src} alt="Ready to send" className="h-24 rounded-xl" /><IconButton size="small" onClick={clearPhoto} aria-label="Remove photo" sx={{ position: 'absolute', top: 4, right: 4, bgcolor: 'secondary.main', color: '#fff', '&:hover': { bgcolor: 'error.main' } }}><X size={16} /></IconButton></div>}
          <div className="flex items-end gap-1"><label className="relative grid size-12 shrink-0 cursor-pointer place-items-center rounded-full text-primary hover:bg-sky focus-within:outline-3 focus-within:outline-[#5aa0f2]"><ImagePlus /><input type="file" accept="image/*" onChange={choosePhoto} aria-label="Add a photo" className="absolute inset-0 cursor-pointer opacity-0" /></label>
            <textarea value={text} onChange={(e) => write(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia('(pointer: fine)').matches) send(e); }} rows={1} maxLength={2000} aria-label="Message" placeholder="Write a message" className="field-sizing-content max-h-36 min-h-12 flex-1 resize-none rounded-2xl border border-line px-4 py-2.5 placeholder:text-muted" />
            <IconButton type="submit" disabled={sending || (!text.trim() && !photo)} aria-label="Send" sx={{ width: 48, height: 48, bgcolor: 'primary.main', color: 'primary.contrastText', '&:hover': { bgcolor: 'primary.dark' }, '&.Mui-disabled': { bgcolor: 'var(--color-line)', color: 'var(--color-muted)' } }}><SendHorizontal size={21} /></IconButton></div>
        </form>
      ) : <div className="border-t border-line p-4 text-center">{chat.blockedByMe ? <>You blocked this student. <Button size="small" onClick={() => setBlock(false)}>Unblock</Button></> : 'You cannot send messages in this chat.'}</div>}
      {reporting && <ReportDialog target={reporting} onClose={() => setReporting(null)} />}
      <Confirm open={blocking} title={`Block ${chat.partner.name}?`} confirm="Block" danger onConfirm={() => setBlock(true)} onClose={() => setBlocking(false)}>You will not see each other’s profile, rooms or messages. Open requests between you are cancelled. They are not told.</Confirm>
    </div>
  );
}
