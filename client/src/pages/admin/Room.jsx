import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert, Button, Chip } from '@mui/material';
import { Failed } from '../../components/Feedback';
import RoomMap from '../../components/RoomMap';
import { useApp } from '../../context/AppContext';
import { useLoad } from '../../hooks/useLoad';
import { Loading } from '../../layouts/SiteLayout';
import { admin } from '../../services/api';
import { FURNISHING, place, PREFERRED, REASONS, rupees, shortDate, STATUS } from '../../utils/labels';
import { Facts, Gallery } from '../rooms/RoomDetails';
import { NoteDialog, Page, useAct, when } from './parts';
import { FLAGS } from './Rooms';

export default function Room() {
  const { id } = useParams();
  const { notify } = useApp();
  const { data, error, reload } = useLoad(() => admin.get(`listings/${id}`), [id]);
  const act = useAct(reload);
  const [rejecting, setRejecting] = useState(false);
  if (error) return <Failed error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const { listing: r, reports } = data;
  const patch = (path, body, done) => act(() => admin.patch(`listings/${r.id}/${path}`, body), done);
  return (
    <Page title={r.title} action={<Button component={Link} to="/admin/rooms">All rooms</Button>}>
      <div className="mb-4 flex flex-wrap gap-2"><Chip label={STATUS[r.status].label} color={STATUS[r.status].color} />{r.verified && <Chip label="Verified" color="success" />}{r.flags.map((f) => <Chip key={f} label={FLAGS[f]} color="warning" />)}</div>
      {r.reviewNote && <Alert severity="info" sx={{ mb: 3 }}>Last reason given: {r.reviewNote}</Alert>}
      <div className="mb-6 flex flex-wrap gap-3">
        {['pending', 'rejected'].includes(r.status) && <Button variant="contained" onClick={() => patch('approve', null, 'Room approved')}>Approve</Button>}
        {['pending', 'active', 'paused', 'filled', 'expired'].includes(r.status) && <Button variant="outlined" color="error" onClick={() => setRejecting(true)}>{r.status === 'pending' ? 'Reject' : 'Take down'}</Button>}
        {['active', 'paused', 'pending'].includes(r.status) && !r.verified && <Button variant="outlined" onClick={() => patch('verify', { verified: true }, 'Room verified')}>Mark as verified</Button>}
        {r.verified && <Button variant="outlined" onClick={() => patch('verify', { verified: false }, 'Badge removed')}>Remove Verified badge</Button>}
      </div>
      <div className="grid gap-6 lg:grid-cols-2"><div className="min-w-0"><Gallery room={r} /></div>
        <section className="panel"><Facts items={[['Rent', r.rent ? rupees(r.rent) : 'None'], ['Deposit', rupees(r.deposit)], ['Type', r.categoryName], ['Furnishing', FURNISHING[r.furnishing]], ['For', PREFERRED[r.preferredGender]], ['Beds free', r.availableBeds], ['College', r.college ?? 'Not given'], ['Posted', r.publishedAt ? shortDate(r.publishedAt) : 'Not yet'], ['Room ID', r.id]]} /><p className="mt-5 text-sm text-muted">Posted by</p><p><Link to={`/admin/students/${r.ownerId}`} className="link">{r.owner.name}</Link></p></section>
        <section className="panel"><h2 className="mb-2 text-lg">Description</h2><p className="whitespace-pre-wrap wrap-anywhere">{r.description || 'None'}</p></section>
        <section className="panel"><h2 className="mb-2 text-lg">Address</h2><p className="mb-3">{place(r.street, r.area, r.city, r.postalCode, r.state)}</p>{r.lat != null ? <RoomMap key={r.id} point={[r.lat, r.lng]} /> : <p className="text-muted">No map pin.</p>}</section></div>
      {reports.length > 0 && <section className="panel mt-6"><h2 className="mb-2 text-lg">Reports about this room</h2><ul className="divide-y divide-line">{reports.map((p) => <li key={p.id} className="py-3"><p className="font-semibold">{REASONS[p.reason]}</p>{p.details && <p className="wrap-anywhere">{p.details}</p>}<p className="text-sm text-muted">{p.reporter}, {when(p.createdAt)}, {p.status}</p></li>)}</ul></section>}
      {rejecting && <NoteDialog title={r.status === 'pending' ? 'Reject this room?' : 'Take down this room?'} text="The student sees this reason. They can fix the room and send it again." required danger button={r.status === 'pending' ? 'Reject' : 'Take down'} onClose={() => setRejecting(false)} onSend={async (reason) => { await admin.patch(`listings/${r.id}/reject`, { reason }); setRejecting(false); notify('Done. The student has been told.'); reload(); }} />}
    </Page>
  );
}
