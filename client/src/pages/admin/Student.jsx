import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Chip } from '@mui/material';
import Badges from '../../components/Badges';
import { Confirm, Failed } from '../../components/Feedback';
import Person from '../../components/Person';
import { useApp } from '../../context/AppContext';
import { useLoad } from '../../hooks/useLoad';
import { Loading } from '../../layouts/SiteLayout';
import { admin } from '../../services/api';
import { GENDER, REASONS, STATUS } from '../../utils/labels';
import { Facts } from '../rooms/RoomDetails';
import { NoteDialog, Page, useAct, when } from './parts';
import { ACCOUNT } from './Students';

export default function Student() {
  const { id } = useParams();
  const { user, notify } = useApp();
  const navigate = useNavigate();
  const { data, error, reload } = useLoad(() => admin.get(`students/${id}`), [id]);
  const act = useAct(reload);
  const [asking, setAsking] = useState(null);
  if (error) return <Failed error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const { student: s, rooms, reports } = data;
  const send = async (action, reason) => { await admin.patch(`students/${s.id}`, { action, reason }); setAsking(null); notify('Done'); reload(); };
  return (
    <Page title={s.name} action={<Button component={Link} to="/admin/students">All students</Button>}>
      {s.suspendedReason && <Alert severity="error" sx={{ mb: 3 }}>Suspended: {s.suspendedReason}</Alert>}
      <section className="panel"><div className="mb-5 flex items-center gap-4"><Person name={s.name} photo={s.photo} size={64} /><div className="grid gap-2"><Chip size="small" label={ACCOUNT[s.status][0]} color={ACCOUNT[s.status][1]} sx={{ justifySelf: 'start' }} /><Badges student={{ emailVerified: s.emailVerified, collegeEmailVerified: s.collegeEmail, idVerified: s.idVerified }} /></div></div>
        <Facts items={[['Email', s.email], ['Mobile', s.mobile], s.collegeEmail && ['College email', s.collegeEmail], ['College', s.college], ['Course', s.course], ['City', s.city], ['Gender', GENDER[s.gender]], ['Joined', when(s.joinedAt)], ['Last login', when(s.lastLoginAt)]]} />
        <div className="mt-6 flex flex-wrap gap-3">{s.status === 'suspended' ? <Button variant="contained" onClick={() => act(() => admin.patch(`students/${s.id}`, { action: 'activate' }), 'Account is active again')}>Activate account</Button> : <Button variant="outlined" color="error" onClick={() => setAsking('suspend')}>Suspend account</Button>}
          {Boolean(s.idVerified) && <Button variant="outlined" onClick={() => setAsking('unverify')}>Remove student ID badge</Button>}{user.role === 'admin' && <Button color="error" onClick={() => setAsking('delete')}>Delete account</Button>}</div></section>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <section className="panel"><h2 className="mb-2 text-lg">Rooms</h2>{rooms.length ? <ul className="divide-y divide-line">{rooms.map((r) => <li key={r.id} className="flex items-center justify-between gap-3 py-2.5"><Link to={`/admin/rooms/${r.id}`} className="link wrap-anywhere">{r.title}</Link><Chip size="small" label={STATUS[r.status].label} color={STATUS[r.status].color} /></li>)}</ul> : <p className="text-muted">No rooms posted.</p>}</section>
        <section className="panel"><h2 className="mb-2 text-lg">Reports about this student</h2>{reports.length ? <ul className="divide-y divide-line">{reports.map((r) => <li key={r.id} className="py-2.5"><p className="font-semibold">{REASONS[r.reason]} <span className="font-normal text-muted">({r.type === 'user' ? 'profile' : r.type === 'listing' ? 'room' : r.type === 'post' ? 'community post' : r.type})</span></p>{r.details && <p className="wrap-anywhere">{r.details}</p>}<p className="text-sm text-muted">{when(r.createdAt)}, {r.status}</p></li>)}</ul> : <p className="text-muted">No reports.</p>}</section></div>
      {asking === 'suspend' && <NoteDialog title={`Suspend ${s.name}?`} text="They are logged out now and their rooms are hidden. They see this reason." required danger button="Suspend" onSend={(note) => send('suspend', note)} onClose={() => setAsking(null)} />}
      {asking === 'unverify' && <NoteDialog title="Remove the student ID badge?" button="Remove badge" onSend={(note) => send('unverify', note)} onClose={() => setAsking(null)} />}
      <Confirm open={asking === 'delete'} title={`Delete ${s.name}’s account?`} confirm="Delete account" danger onClose={() => setAsking(null)} onConfirm={async () => { try { await admin.remove(`students/${s.id}`); notify('Account deleted'); navigate('/admin/students', { replace: true }); } catch (err) { notify(err.message, 'error'); } }}>Their profile, rooms, photos and messages are removed. This cannot be undone. To stop someone for now, suspend them instead.</Confirm>
    </Page>
  );
}
