import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, TextField } from '@mui/material';
import { Heart, Plus } from 'lucide-react';
import { CardSkeletons, Confirm, Empty, Failed, FormError } from '../../components/Feedback';
import { Field } from '../../components/Fields';
import RoomCard from '../../components/RoomCard';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { useLoad } from '../../hooks/useLoad';
import { api } from '../../services/api';

function NameDialog({ item, onClose, onSaved }) {
  const { control, send, failure, busy } = useApiForm({ defaultValues: { name: item?.name ?? '' } });
  return <Dialog open onClose={busy ? undefined : onClose}><form noValidate onSubmit={send(async ({ name }) => { await (item ? api.renameList(item.id, name) : api.addList(name)); onSaved(); })}><DialogTitle sx={{ fontWeight: 700 }}>{item ? 'Rename list' : 'New list'}</DialogTitle><DialogContent><div className="grid gap-4 pt-1"><Field control={control} name="name" label="Name" required slotProps={{ htmlInput: { maxLength: 40 } }} hint="For example: Near college" /><FormError>{failure}</FormError></div></DialogContent><DialogActions sx={{ p: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" variant="contained" loading={busy}>Save</Button></DialogActions></form></Dialog>;
}

export default function SavedRooms() {
  const { notify } = useApp();
  const { data, loading, error, reload, setData } = useLoad(() => Promise.all([api.favorites(), api.lists()]).then(([rooms, lists]) => ({ items: rooms.items, lists: lists.items })));
  const [list, setList] = useState(0);
  const [picked, setPicked] = useState([]);
  const [open, setOpen] = useState(null);
  if (error) return <div className="wrap py-8"><Failed error={error} onRetry={reload} /></div>;
  const current = data?.lists.find((l) => l.id === list);
  const shown = data?.items.filter((r) => !current || r.listId === current.id) ?? [];
  const compare = picked.filter((id) => data?.items.some((r) => r.id === id));
  const pick = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 4 ? (notify('Compare up to 4 rooms.', 'warning'), p) : [...p, id]));
  const move = async (room, listId) => { try { await api.moveToList(room.id, listId || null); setData((d) => ({ ...d, items: d.items.map((r) => (r.id === room.id ? { ...r, listId: listId || null } : r)) })); notify('Moved'); } catch (err) { notify(err.message, 'error'); } };
  return (
    <div className="wrap py-8"><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h1>Saved rooms</h1><Button component={Link} to="/recent">Recently viewed</Button></div>
      {loading && !data ? <CardSkeletons count={3} /> : data.items.length || data.lists.length ? <>
        <div className="mb-5 flex flex-wrap items-center gap-2"><Chip clickable label={`All (${data.items.length})`} onClick={() => setList(0)} color={current ? 'default' : 'primary'} variant={current ? 'outlined' : 'filled'} aria-pressed={!current} />{data.lists.map((l) => <Chip key={l.id} translate="no" clickable label={`${l.name} (${data.items.filter((r) => r.listId === l.id).length})`} onClick={() => setList(l.id)} color={l.id === list ? 'primary' : 'default'} variant={l.id === list ? 'filled' : 'outlined'} aria-pressed={l.id === list} />)}<Button size="small" startIcon={<Plus size={18} />} onClick={() => setOpen({ name: true })}>New list</Button>{current && <><Button size="small" onClick={() => setOpen({ name: true, item: current })}>Rename</Button><Button size="small" color="error" onClick={() => setOpen({ remove: current })}>Delete list</Button></>}</div>
        {data.items.length > 1 && <div className="sticky top-19 z-20 mb-5 flex flex-wrap items-center gap-3 rounded-2xl bg-sky p-3 pl-4"><p className="mr-auto">{compare.length < 2 ? 'Tick 2 to 4 rooms to compare them.' : `${compare.length} rooms chosen`}</p><Button size="small" variant="contained" component={Link} to={`/compare?ids=${compare.join(',')}`} disabled={compare.length < 2}>Compare</Button></div>}
        {shown.length ? <div className="cards">{shown.map((room) => <RoomCard key={room.id} room={room} onUnsave={() => setData((d) => ({ ...d, items: d.items.filter((r) => r.id !== room.id) }))}>
          <FormControlLabel control={<Checkbox size="small" checked={compare.includes(room.id)} onChange={() => pick(room.id)} />} label="Compare" />{data.lists.length > 0 && <TextField select size="small" label="List" value={room.listId ?? 0} onChange={(e) => move(room, e.target.value)} sx={{ flex: 1, minWidth: 130 }}><MenuItem value={0}>No list</MenuItem>{data.lists.map((l) => <MenuItem key={l.id} value={l.id} translate="no">{l.name}</MenuItem>)}</TextField>}</RoomCard>)}</div> : <p className="panel text-center text-muted">This list is empty. Choose it on a saved room to add the room.</p>}
      </> : <Empty icon={Heart} title="Nothing saved yet" action={<Button component={Link} to="/rooms" variant="contained">Find a room</Button>}>Tap the heart on a room to keep it here.</Empty>}
      {open?.name && <NameDialog item={open.item} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); notify('Saved'); reload(); }} />}
      <Confirm open={Boolean(open?.remove)} title="Delete this list?" confirm="Delete list" danger onClose={() => setOpen(null)} onConfirm={async () => { try { await api.deleteList(open.remove.id); setList(0); reload(); } catch (err) { notify(err.message, 'error'); } setOpen(null); }}>The rooms in it stay saved.</Confirm>
    </div>
  );
}
