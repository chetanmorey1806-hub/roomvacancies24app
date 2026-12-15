import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@mui/material';
import { Megaphone } from 'lucide-react';
import { CardSkeletons, Confirm, Empty, Failed } from '../../components/Feedback';
import DocumentDialog from '../../components/DocumentDialog';
import RoomCard from '../../components/RoomCard';
import { useApp } from '../../context/AppContext';
import { useLoad } from '../../hooks/useLoad';
import { api } from '../../services/api';

const ACTIONS = { active: [['paused', 'Pause'], ['filled', 'Mark as filled']], paused: [['active', 'Open again'], ['filled', 'Mark as filled']], filled: [['active', 'Open again']] };
const DONE = { active: 'Room is open again', paused: 'Room paused. Students cannot find it now.', filled: 'Marked as filled' };

export default function MyRooms() {
  const { notify } = useApp();
  const { data, loading, error, reload, setData } = useLoad(api.myRooms);
  const [deleting, setDeleting] = useState(null);
  const [verifying, setVerifying] = useState(null);
  const setStatus = async (room, status) => {
    try {
      const { listing } = await api.setRoomStatus(room.id, status);
      setData((d) => ({ items: d.items.map((r) => (r.id === room.id ? { ...r, status: listing.status } : r)) }));
      notify(DONE[status]);
    } catch (err) { notify(err.message, 'error'); }
  };
  const remove = async () => {
    try { await api.deleteRoom(deleting.id); setData((d) => ({ items: d.items.filter((r) => r.id !== deleting.id) })); notify('Room deleted'); setDeleting(null); } catch (err) { notify(err.message, 'error'); }
  };
  return (
    <div className="wrap py-8"><div className="mb-6 flex items-center justify-between gap-4"><h1>My rooms</h1>{data?.items.length > 0 && <Button component={Link} to="/post" variant="contained">Post a room</Button>}</div>
      {error ? <Failed error={error} onRetry={reload} /> : loading && !data ? <CardSkeletons count={3} /> : data.items.length ? (
        <div className="cards">{data.items.map((room) => (
          <RoomCard key={room.id} room={room}>
            {room.reviewNote && <p className="w-full rounded-xl bg-page p-3 text-sm"><strong>Not approved:</strong> <span translate="no">{room.reviewNote}</span><span className="mt-1 block">Edit the room to send it again.</span></p>}
            <Button size="small" variant="outlined" component={Link} to={`/rooms/${room.id}/edit`}>{room.status === 'draft' ? 'Finish draft' : 'Edit'}</Button>
            {ACTIONS[room.status]?.map(([status, label]) => <Button key={status} size="small" variant="outlined" onClick={() => setStatus(room, status)}>{label}</Button>)}
            {!room.verified && ['active', 'paused', 'pending'].includes(room.status) && <Button size="small" variant="outlined" onClick={() => setVerifying(room)}>Verify</Button>}
            <Button size="small" color="error" onClick={() => setDeleting(room)}>Delete</Button>
          </RoomCard>))}</div>
      ) : <Empty icon={Megaphone} title="You have not posted a room" action={<Button component={Link} to="/post" variant="contained">Post a room</Button>}>Have a free bed? Post it and students can call you.</Empty>}
      {verifying && <DocumentDialog kind="listing" room={verifying} onClose={() => setVerifying(null)} onSent={() => setVerifying(null)} />}
      <Confirm open={Boolean(deleting)} title="Delete this room?" confirm="Delete room" danger onConfirm={remove} onClose={() => setDeleting(null)}>“{deleting?.title}” and its photos will be removed. This cannot be undone.</Confirm>
    </div>
  );
}
