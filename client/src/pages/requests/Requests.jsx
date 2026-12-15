import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Skeleton, Tab, Tabs } from '@mui/material';
import { CalendarClock, Handshake, Inbox } from 'lucide-react';
import ChatButton from '../../components/ChatButton';
import { Confirm, Empty, Failed, FormError } from '../../components/Feedback';
import Person from '../../components/Person';
import { VisitTime } from '../../components/RequestDialog';
import { useApp } from '../../context/AppContext';
import { useLiveEvent } from '../../context/LiveContext';
import { useApiForm } from '../../hooks/useApiForm';
import { useLoad } from '../../hooks/useLoad';
import { api } from '../../services/api';

const STATUS = { pending: ['Waiting', 'warning'], accepted: ['Accepted', 'success'], rejected: ['Declined', 'default'], visit_scheduled: ['Visit confirmed', 'success'], completed: ['Visit done', 'primary'], cancelled: ['Cancelled', 'default'] };
const dateTime = (v) => new Date(v).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const past = (v) => new Date(v) <= new Date();

function TimeDialog({ title, button, onSend, onClose }) {
  const { control, send, failure, busy } = useApiForm({ defaultValues: { visitAt: '' } });
  return <Dialog open onClose={busy ? undefined : onClose}><form noValidate onSubmit={send(async ({ visitAt }) => onSend(new Date(visitAt).toISOString()))}><DialogTitle sx={{ fontWeight: 700 }}>{title}</DialogTitle><DialogContent><div className="grid gap-4 pt-1"><VisitTime control={control} /><FormError>{failure}</FormError></div></DialogContent><DialogActions sx={{ p: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" variant="contained" loading={busy}>{button}</Button></DialogActions></form></Dialog>;
}

const Card = ({ student, status, label, children, actions }) => (
  <article className="panel flex flex-col gap-3"><div className="flex items-center gap-3"><Person name={student.name} photo={student.photo} /><div className="min-w-0 flex-1"><h3 className="text-base wrap-anywhere"><Link to={`/students/${student.id}`} className="hover:underline">{student.name}</Link></h3><p className="text-sm text-muted wrap-anywhere">{student.college}</p></div><Chip size="small" label={label ?? STATUS[status][0]} color={STATUS[status][1]} /></div>{children}<div className="mt-auto flex flex-wrap gap-2 empty:hidden">{actions}</div></article>
);

function VisitCard({ v, act, askTime, askCancel }) {
  const open = ['pending', 'accepted', 'visit_scheduled'].includes(v.status);
  const go = (action, done) => () => act(v, action, done);
  const waitingForMe = v.status === 'pending' && (v.received ? !v.suggestedAt : Boolean(v.suggestedAt));
  return (
    <Card student={v.student} status={v.status} label={v.selected ? 'Selected as roommate' : waitingForMe ? 'Needs your answer' : undefined} actions={<>
      {v.received && v.status === 'pending' && !v.suggestedAt && <><Button size="small" variant="contained" onClick={go('accept', v.kind === 'visit' ? 'Visit confirmed' : 'Request accepted')}>{v.kind === 'visit' ? 'Confirm visit' : 'Accept'}</Button></>}
      {v.received && v.status === 'pending' && <Button size="small" variant="outlined" onClick={go('reject', 'Request declined')}>Decline</Button>}
      {v.received && open && <Button size="small" variant="outlined" onClick={() => askTime(v, 'suggest')}>{v.visitAt || v.suggestedAt ? 'Suggest another time' : 'Suggest a visit time'}</Button>}
      {v.received && v.status === 'visit_scheduled' && past(v.visitAt) && <Button size="small" variant="contained" onClick={go('complete', 'Marked as done')}>Visit is done</Button>}
      {!v.received && v.status === 'visit_scheduled' && past(v.visitAt) && <Button size="small" variant="contained" onClick={go('complete', 'Marked as done. You can write a review now.')}>I visited</Button>}
      {v.status === 'completed' && (v.received || v.room.id) && <Button size="small" variant="contained" component={Link} to={v.received ? `/students/${v.student.id}` : `/rooms/${v.room.id}`}>Write a review</Button>}
      {v.received && ['accepted', 'visit_scheduled', 'completed'].includes(v.status) && <Button size="small" variant="outlined" onClick={go(v.selected ? 'unselect' : 'select', v.selected ? 'Selection removed' : 'Student selected')}>{v.selected ? 'Undo selection' : 'Select as roommate'}</Button>}
      {!v.received && v.status === 'pending' && v.suggestedAt && !past(v.suggestedAt) && <Button size="small" variant="contained" onClick={go('accept_time', 'Visit confirmed')}>Agree to this time</Button>}
      {!v.received && open && <Button size="small" variant="outlined" onClick={() => askTime(v, 'ask_visit')}>{v.visitAt || v.suggestedAt ? 'Change time' : 'Ask to visit'}</Button>}
      {v.status !== 'rejected' && v.status !== 'cancelled' && <ChatButton target={{ userId: v.student.id }} size="small" variant="outlined" />}
      {open && (v.status !== 'pending' || !v.received) && <Button size="small" color="error" onClick={() => askCancel(v)}>Cancel</Button>}
    </>}>
      <p>{v.received ? (v.kind === 'visit' ? 'Wants to visit ' : 'Interested in ') : (v.kind === 'visit' ? 'You asked to visit ' : 'You are interested in ')}{v.room.id ? <Link to={`/rooms/${v.room.id}`} className="link">{v.room.title}</Link> : <strong>{v.room.title} (removed)</strong>}</p>
      {v.suggestedAt ? <p className="flex items-center gap-2"><CalendarClock size={19} className="shrink-0 text-primary" /><span>{v.received ? 'You suggested' : `${v.student.name} suggested`} <strong>{dateTime(v.suggestedAt)}</strong></span></p> : v.visitAt && <p className="flex items-center gap-2"><CalendarClock size={19} className="shrink-0 text-primary" /><strong>{dateTime(v.visitAt)}</strong></p>}
      {v.message && <p className="rounded-xl bg-page p-3 whitespace-pre-wrap wrap-anywhere">{v.message}</p>}
    </Card>
  );
}

const RoommateCard = ({ r, answer, askCancel }) => (
  <Card student={r.student} status={r.status} label={r.status === 'pending' && !r.sentByMe ? 'Needs your answer' : undefined} actions={<>
    {r.status === 'pending' && !r.sentByMe && <><Button size="small" variant="contained" onClick={() => answer(r, 'accepted', 'Request accepted')}>Accept</Button><Button size="small" variant="outlined" onClick={() => answer(r, 'rejected', 'Request declined')}>Decline</Button></>}
    {r.status === 'accepted' && <ChatButton target={{ userId: r.student.id }} size="small" variant="contained" />}
    {(r.status === 'accepted' || (r.status === 'pending' && r.sentByMe)) && <Button size="small" color="error" onClick={() => askCancel(r)}>{r.status === 'accepted' ? 'End connection' : 'Cancel request'}</Button>}
  </>}><p>{r.sentByMe ? 'You asked them to be your roommate.' : 'Wants to be your roommate.'}</p>{r.message && <p className="rounded-xl bg-page p-3 whitespace-pre-wrap wrap-anywhere">{r.message}</p>}</Card>
);

export default function Requests() {
  const { notify } = useApp();
  const [params, setParams] = useSearchParams();
  const tab = ['sent', 'roommates'].includes(params.get('tab')) ? params.get('tab') : 'received';
  const visits = useLoad(api.visits);
  const mates = useLoad(api.roommateRequests);
  const [timing, setTiming] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  useLiveEvent('notification', () => { visits.reload(); mates.reload(); });

  const act = async (v, action, done) => { try { await api.changeVisit(v.id, action); notify(done); } catch (err) { notify(err.message, 'error'); } visits.reload(); };
  const answer = async (r, status, done) => { try { await api.answerRoommateRequest(r.id, status); notify(done); } catch (err) { notify(err.message, 'error'); } mates.reload(); };
  const source = tab === 'roommates' ? mates : visits;
  const items = source.data?.items.filter((i) => tab === 'roommates' || i.received === (tab === 'received')) ?? [];
  const waiting = visits.data?.items.filter((v) => v.received && v.status === 'pending' && !v.suggestedAt).length ?? 0;
  const asked = mates.data?.items.filter((r) => !r.sentByMe && r.status === 'pending').length ?? 0;
  const empty = {
    received: <Empty icon={Inbox} title="No requests yet" action={<Button component={Link} to="/my-rooms" variant="contained">My rooms</Button>}>When a student asks about your room, it appears here.</Empty>,
    sent: <Empty icon={CalendarClock} title="You have not asked to visit a room" action={<Button component={Link} to="/rooms" variant="contained">Find a room</Button>}>Open a room and choose Ask to visit.</Empty>,
    roommates: <Empty icon={Handshake} title="No roommate requests" action={<Button component={Link} to="/roommates" variant="contained">Find roommates</Button>}>See students who match your preferences.</Empty>,
  };
  return (
    <div className="wrap py-8"><h1 className="mb-4">Requests</h1>
      <Tabs value={tab} onChange={(e, v) => setParams({ tab: v }, { replace: true })} variant="fullWidth" sx={{ mb: 3, maxWidth: 560, borderBottom: '1px solid var(--color-line)', '& .MuiTab-root': { textTransform: 'none', fontWeight: 700, fontSize: '1rem', px: 1 } }}>
        <Tab value="received" label={`My rooms${waiting ? ` (${waiting})` : ''}`} /><Tab value="sent" label="Sent" /><Tab value="roommates" label={`Roommates${asked ? ` (${asked})` : ''}`} /></Tabs>
      {source.error ? <Failed error={source.error} onRetry={source.reload} /> : !source.data ? <div className="grid gap-5 md:grid-cols-2"><Skeleton variant="rounded" height={170} /><Skeleton variant="rounded" height={170} /></div>
        : items.length ? <div className="grid gap-5 md:grid-cols-2">{items.map((i) => (tab === 'roommates' ? <RoommateCard key={i.id} r={i} answer={answer} askCancel={(r) => setCancelling({ roommate: r })} /> : <VisitCard key={i.id} v={i} act={act} askTime={(v, action) => setTiming({ v, action })} askCancel={(v) => setCancelling({ visit: v })} />))}</div> : empty[tab]}
      {timing && <TimeDialog title={timing.action === 'suggest' ? 'Suggest a visit time' : 'When do you want to visit?'} button="Send" onClose={() => setTiming(null)} onSend={async (at) => { await api.changeVisit(timing.v.id, timing.action, at); setTiming(null); notify('Time sent'); visits.reload(); }} />}
      <Confirm open={Boolean(cancelling)} title={cancelling?.roommate?.status === 'accepted' ? 'End this connection?' : 'Cancel this request?'} confirm={cancelling?.roommate?.status === 'accepted' ? 'End connection' : 'Cancel request'} danger onClose={() => setCancelling(null)}
        onConfirm={async () => { if (cancelling.roommate) await answer(cancelling.roommate, 'cancelled', 'Done'); else await act(cancelling.visit, 'cancel', 'Request cancelled'); setCancelling(null); }}>{cancelling?.roommate?.status === 'accepted' ? 'Your chat stays. Use Block if you do not want messages.' : 'You can send a new one later.'}</Confirm>
    </div>
  );
}
