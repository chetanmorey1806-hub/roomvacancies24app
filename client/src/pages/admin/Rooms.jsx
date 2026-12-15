import { Link } from 'react-router-dom';
import { Chip } from '@mui/material';
import { Cover } from '../../components/RoomCard';
import { place, rupees, shortDate, STATUS } from '../../utils/labels';
import { Filter, Item, Items, Page, SearchBox, useList } from './parts';

export const FLAGS = { reported: 'Reported', cheap: 'Rent far below the city average', copied: 'Same text as another student’s room', advance: 'Text mentions paying in advance', many: 'Many rooms from one student' };
export default function Rooms() {
  const list = useList('listings');
  const { query, set } = list;
  return (
    <Page title="Rooms">
      <div className="mb-5 grid gap-4"><SearchBox label="Title, room ID, city or student" value={query.q} onSearch={(q) => set({ q })} />
        <Filter value={query.check ? 'check' : query.status ?? ''} onChange={(v) => set(v === 'check' ? { check: '1', status: '' } : { status: v, check: '' })} options={[['', 'All'], ['pending', 'To approve'], ['check', 'Look closer'], ['active', 'Open'], ['paused', 'Paused'], ['filled', 'Filled'], ['rejected', 'Rejected']]} />
        {query.check && <p className="text-sm text-muted">These rooms match a warning sign. That does not prove they are fake. Check them before you decide.</p>}</div>
      <Items list={list} empty="No rooms here.">{(r) => (
        <Item key={r.id}><Link to={`/admin/rooms/${r.id}`} className="flex gap-4"><span className="size-18 shrink-0 overflow-hidden rounded-xl"><Cover name={r.cover} type={r.category} label={false} /></span><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2"><strong className="wrap-anywhere text-navy">{r.title}</strong><Chip size="small" label={STATUS[r.status].label} color={STATUS[r.status].color} />{Boolean(r.verified) && <Chip size="small" label="Verified" color="success" variant="outlined" />}</span><span className="block text-muted">{place(r.area, r.city)}, {r.rent ? rupees(r.rent) : 'no rent'}, by {r.owner}</span><span className="block text-sm text-muted">{r.id}, changed {shortDate(r.updatedAt)}</span>{r.flags.length > 0 && <span className="mt-1.5 flex flex-wrap gap-1.5">{r.flags.map((f) => <Chip key={f} size="small" color="warning" label={FLAGS[f]} />)}</span>}</span></Link></Item>)}</Items>
    </Page>
  );
}
