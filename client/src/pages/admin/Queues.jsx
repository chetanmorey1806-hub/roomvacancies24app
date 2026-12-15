import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Chip } from '@mui/material';
import { Stars } from '../../components/Reviews';
import { useApp } from '../../context/AppContext';
import { admin } from '../../services/api';
import { place, REASONS, shortDate } from '../../utils/labels';
import { Filter, Item, Items, NoteDialog, Page, PrivatePhoto, useAct, useList, when } from './parts';

const TYPE = { listing: 'Room', user: 'Student', message: 'Chat message', review: 'Review', post: 'Community post' };
const REPORT = { open: ['Open', 'warning'], investigating: ['Looking into it', 'info'], resolved: ['Action taken', 'success'], dismissed: ['No problem found', 'default'] };
export function Reports() {
  const list = useList('reports');
  const { notify } = useApp();
  const act = useAct(list.reload);
  const [closing, setClosing] = useState(null);
  return (
    <Page title="Reports"><div className="mb-5"><Filter value={list.query.status} onChange={(status) => list.set({ status })} options={[['', 'All'], ['open', 'Open'], ['investigating', 'Looking into it'], ['resolved', 'Action taken'], ['dismissed', 'No problem']]} /></div>
      <Items list={list} empty="No reports here.">{(r) => (
        <Item key={r.id}><div className="flex flex-wrap items-center gap-2"><strong className="text-navy">{TYPE[r.type]}: {REASONS[r.reason]}</strong><Chip size="small" label={REPORT[r.status][0]} color={REPORT[r.status][1]} /></div>
          {r.details && <p className="mt-1 wrap-anywhere">{r.details}</p>}
          {r.target ? <blockquote className="my-3 rounded-xl bg-page p-3"><p className="whitespace-pre-wrap wrap-anywhere">{r.target.title || 'Photo without text'}</p><p className="mt-1 text-sm">By <Link to={`/admin/students/${r.target.userId}`} className="link">{r.target.userName}</Link>{r.target.roomId && <>, <Link to={`/admin/rooms/${r.target.roomId}`} className="link">open room</Link></>}{r.target.reviewId && <>, <Link to="/admin/reviews" className="link">open reviews</Link></>}</p>{r.target.canRemove && <div className="mt-2"><Button size="small" variant="outlined" color="error" onClick={() => act(() => admin.remove(`reports/${r.id}/post`), 'Post removed')}>Remove this post</Button></div>}{r.target.hasImage && <PrivatePhoto path={`reports/${r.id}/photo`} label="Show the photo" />}</blockquote> : <p className="my-3 text-muted">This was deleted.</p>}
          <p className="text-sm text-muted">Reported by <Link to={`/admin/students/${r.reporterId}`} className="underline">{r.reporter}</Link>, {when(r.createdAt)}{r.handledBy && `. Handled by ${r.handledBy}`}{r.note && `: ${r.note}`}</p>
          <div className="mt-3 flex flex-wrap gap-2">{r.status === 'open' && <Button size="small" variant="outlined" onClick={() => act(() => admin.patch(`reports/${r.id}`, { status: 'investigating' }), 'Marked')}>Looking into it</Button>}{['open', 'investigating'].includes(r.status) ? <><Button size="small" variant="contained" onClick={() => setClosing({ r, status: 'resolved' })}>Action taken</Button><Button size="small" variant="outlined" onClick={() => setClosing({ r, status: 'dismissed' })}>No problem found</Button></> : <Button size="small" onClick={() => act(() => admin.patch(`reports/${r.id}`, { status: 'open' }), 'Opened again')}>Open again</Button>}</div></Item>)}</Items>
      {closing && <NoteDialog title={closing.status === 'resolved' ? 'Close as action taken?' : 'Close as no problem?'} text={closing.status === 'resolved' ? 'Take down the room or suspend the student first. This only closes the report and thanks the reporter.' : 'The reporter is told that no problem was found.'} label="Note for the team" button="Close report" onClose={() => setClosing(null)} onSend={async (note) => { await admin.patch(`reports/${closing.r.id}`, { status: closing.status, note }); setClosing(null); notify('Report closed'); list.reload(); }} />}
    </Page>
  );
}

const DECISION = { pending: ['Waiting', 'warning'], approved: ['Approved', 'success'], rejected: ['Rejected', 'error'] };
const decisions = [['', 'All'], ['pending', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Rejected']];
const Reject = ({ title, text, path, list, onClose }) => { const { notify } = useApp(); return <NoteDialog title={title} text={text} required danger button="Reject" onClose={onClose} onSend={async (note) => { await admin.patch(path, { status: 'rejected', note }); onClose(); notify('Rejected. The student has been told.'); list.reload(); }} />; };

export function Verifications() {
  const list = useList('verifications');
  const act = useAct(list.reload);
  const [rejecting, setRejecting] = useState(null);
  return (
    <Page title="Verification"><div className="mb-5 grid gap-3"><Filter value={list.query.status} onChange={(status) => list.set({ status })} options={decisions} /><p className="text-sm text-muted">The document is deleted as soon as you approve or reject. Each time one is opened, it is written to the audit log.</p></div>
      <Items list={list} empty="No verification requests here.">{(v) => (
        <Item key={v.id}><div className="flex flex-wrap items-center gap-2"><strong className="text-navy">{v.kind === 'listing' ? 'Room' : 'Student ID card'}</strong><Chip size="small" label={DECISION[v.status][0]} color={DECISION[v.status][1]} /></div>
          <p className="mt-1">{v.kind === 'listing' && <><Link to={`/admin/rooms/${v.roomId}`} className="link wrap-anywhere">{v.room}</Link>, by </>}<Link to={`/admin/students/${v.userId}`} className="link">{v.name}</Link></p>
          {v.kind === 'student_id' && <p>{place(v.college, v.course, v.academicYear)}{v.dateOfBirth && `, born ${shortDate(v.dateOfBirth)}`}{v.collegeEmail && `, ${v.collegeEmail}`}</p>}
          <p className="text-sm text-muted">{when(v.createdAt)}{v.reviewedBy && `. Decided by ${v.reviewedBy}`}{v.note && `: ${v.note}`}</p>
          {v.status === 'pending' && <div className="mt-3 grid justify-items-start gap-3">{Boolean(v.hasDocument) && <PrivatePhoto path={`verifications/${v.id}/document`} label="Show the document" />}<div className="flex flex-wrap gap-2"><Button size="small" variant="contained" onClick={() => act(() => admin.patch(`verifications/${v.id}`, { status: 'approved' }), 'Approved')}>Approve</Button><Button size="small" variant="outlined" color="error" onClick={() => setRejecting(v)}>Reject</Button></div></div>}</Item>)}</Items>
      {rejecting && <Reject title="Reject this request?" text="The student sees this reason and can send a new photo." path={`verifications/${rejecting.id}`} list={list} onClose={() => setRejecting(null)} />}
    </Page>
  );
}

export function AdminReviews() {
  const list = useList('reviews');
  const act = useAct(list.reload);
  const [rejecting, setRejecting] = useState(null);
  return (
    <Page title="Reviews"><div className="mb-5"><Filter value={list.query.status} onChange={(status) => list.set({ status })} options={decisions} /></div>
      <Items list={list} empty="No reviews here.">{(r) => (
        <Item key={r.id}><div className="flex flex-wrap items-center gap-2"><Stars value={r.rating} /><Chip size="small" label={DECISION[r.status][0]} color={DECISION[r.status][1]} /></div><p className="my-2 whitespace-pre-wrap wrap-anywhere">{r.body}</p>
          <p className="text-sm text-muted">By <Link to={`/admin/students/${r.authorId}`} className="underline">{r.author}</Link> about {r.roomId ? <Link to={`/admin/rooms/${r.roomId}`} className="underline">{r.room}</Link> : <Link to={`/admin/students/${r.subjectId}`} className="underline">{r.subject}</Link>}, {r.afterVisit ? 'after a completed visit' : 'connected as roommates'}, {when(r.createdAt)}{r.note && `. Reason: ${r.note}`}</p>
          <div className="mt-3 flex gap-2">{r.status !== 'approved' && <Button size="small" variant="contained" onClick={() => act(() => admin.patch(`reviews/${r.id}`, { status: 'approved' }), 'Review published')}>Approve</Button>}{r.status !== 'rejected' && <Button size="small" variant="outlined" color="error" onClick={() => setRejecting(r)}>{r.status === 'approved' ? 'Take down' : 'Reject'}</Button>}</div></Item>)}</Items>
      {rejecting && <Reject title="Hide this review?" text="Reject reviews that are abusive, share private details or are not about the stay. A low rating alone is not a reason." path={`reviews/${rejecting.id}`} list={list} onClose={() => setRejecting(null)} />}
    </Page>
  );
}

export function Messages() {
  const list = useList('messages');
  const act = useAct(list.reload);
  return (
    <Page title="Contact messages"><div className="mb-5"><Filter value={list.query.status} onChange={(status) => list.set({ status })} options={[['', 'All'], ['new', 'New'], ['answered', 'Answered']]} /></div>
      <Items list={list} empty="No messages here.">{(m) => (
        <Item key={m.id}><div className="flex flex-wrap items-center gap-2"><strong className="wrap-anywhere text-navy">{m.name}</strong><Chip size="small" label={m.status === 'new' ? 'New' : 'Answered'} color={m.status === 'new' ? 'warning' : 'default'} /></div><p className="text-sm text-muted wrap-anywhere">{m.email}, {when(m.createdAt)}</p><p className="my-3 whitespace-pre-wrap wrap-anywhere">{m.message}</p>
          <div className="flex flex-wrap gap-2"><Button size="small" variant="contained" href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent('Your message to RoomVacancy24')}`}>Reply by email</Button><Button size="small" variant="outlined" onClick={() => act(() => admin.patch(`messages/${m.id}`, { status: m.status === 'new' ? 'answered' : 'new' }), 'Saved')}>{m.status === 'new' ? 'Mark as answered' : 'Mark as new'}</Button></div></Item>)}</Items>
    </Page>
  );
}

const PROGRESS = { pending: 'Waiting', accepted: 'Accepted', rejected: 'Declined', visit_scheduled: 'Visit confirmed', completed: 'Visit done', cancelled: 'Cancelled' };
export function ActivityPage() {
  const list = useList('activity');
  const kind = list.query.kind ?? 'visits';
  return (
    <Page title="Requests"><div className="mb-5 grid gap-3"><Filter value={kind} onChange={(k) => list.set({ kind: k })} options={[['visits', 'Room visits'], ['roommates', 'Roommates']]} /><p className="text-sm text-muted">The messages students write in a request are private and not shown here.</p></div>
      <Items list={list} empty="No requests yet.">{(r) => (
        <Item key={r.id}><div className="flex flex-wrap items-center gap-2"><span><Link to={`/admin/students/${r.fromId}`} className="link">{r.fromName}</Link> asked <Link to={`/admin/students/${r.toId}`} className="link">{r.toName}</Link></span><Chip size="small" label={PROGRESS[r.status]} /></div><p className="text-sm text-muted">{r.title && <>{r.title}, </>}{when(r.createdAt)}{r.visitAt && `, visit ${when(r.visitAt)}`}</p></Item>)}</Items>
    </Page>
  );
}
