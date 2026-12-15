import { Link } from 'react-router-dom';
import { Button } from '@mui/material';
import { History } from 'lucide-react';
import { CardSkeletons, Empty, Failed } from '../../components/Feedback';
import RoomCard from '../../components/RoomCard';
import { useApp } from '../../context/AppContext';
import { useLoad } from '../../hooks/useLoad';
import { api } from '../../services/api';

export default function Recent() {
  const { notify } = useApp();
  const { data, error, reload } = useLoad(api.recentRooms);
  const clear = async () => { try { await api.clearRecent(); reload(); } catch (err) { notify(err.message, 'error'); } };
  return <div className="wrap py-8"><div className="mb-6 flex items-center justify-between gap-3"><h1>Recently viewed</h1>{data?.items.length > 0 && <Button onClick={clear}>Clear</Button>}</div>{error ? <Failed error={error} onRetry={reload} /> : !data ? <CardSkeletons count={3} /> : data.items.length ? <div className="cards">{data.items.map((r) => <RoomCard key={r.id} room={r} />)}</div> : <Empty icon={History} title="Nothing here yet" action={<Button component={Link} to="/rooms" variant="contained">Find a room</Button>}>Rooms you open appear here. Only you can see this.</Empty>}</div>;
}
