import { Link, useSearchParams } from 'react-router-dom';
import { Button, Skeleton } from '@mui/material';
import { Columns3 } from 'lucide-react';
import { Empty, Failed } from '../../components/Feedback';
import { Cover } from '../../components/RoomCard';
import { useLoad } from '../../hooks/useLoad';
import { api } from '../../services/api';
import { FOOD, FURNISHING, isFuture, place, PREFERRED, rupees, shortDate, STATUS } from '../../utils/labels';

const monthly = (r) => r.rent + r.maintenance + r.electricity + r.water;
const ROWS = [['Rent', (r) => rupees(r.rent), (r) => r.rent], ['Rent with monthly charges', (r) => rupees(monthly(r)), monthly], ['Deposit', (r) => rupees(r.deposit), (r) => r.deposit], ['Brokerage', (r) => rupees(r.brokerage), (r) => r.brokerage], ['Area', (r) => place(r.area, r.city)], ['Room type', (r) => r.categoryName], ['Beds free', (r) => r.availableBeds], ['Living there now', (r) => r.currentRoommates], ['For', (r) => PREFERRED[r.preferredGender]], ['Furnishing', (r) => FURNISHING[r.furnishing]], ['Food', (r) => FOOD[r.foodPreference]], ['Distance to college', (r) => (r.collegeDistanceKm != null ? `${r.collegeDistanceKm} km` : 'Not given'), (r) => r.collegeDistanceKm], ['Available from', (r) => (isFuture(r.availableFrom) ? shortDate(r.availableFrom) : 'Now')], ['Rating', (r) => (r.rating.count ? `${r.rating.average} / 5 (${r.rating.count})` : 'No reviews')], ['Verified', (r) => (r.verified ? 'Yes' : 'No')], ['Status', (r) => STATUS[r.status].label]];
export default function Compare() {
  const [params, setParams] = useSearchParams();
  const ids = params.get('ids') ?? '';
  const { data, error, reload } = useLoad(() => (ids ? api.compare(ids) : Promise.resolve({ items: [] })), [ids]);
  const remove = (id) => setParams({ ids: ids.split(',').filter((x) => x !== id).join(',') }, { replace: true });
  if (error) return <div className="wrap py-8"><Failed error={error} onRetry={reload} /></div>;
  if (!data) return <div className="wrap py-8"><Skeleton variant="rounded" height={400} /></div>;
  const rooms = data.items;
  if (!rooms.length) return <div className="wrap py-8"><Empty icon={Columns3} title="Nothing to compare" action={<Button component={Link} to="/saved" variant="contained">Saved rooms</Button>}>Tick 2 to 4 saved rooms, then choose Compare.</Empty></div>;
  const facilities = [...new Map(rooms.flatMap((r) => r.amenities.map((a) => [a.slug, a.name])))];
  return (
    <div className="wrap py-8"><h1 className="mb-2">Compare rooms</h1><p className="mb-5 text-muted">The lowest value in a row is marked.</p>
      <div className="overflow-x-auto rounded-2xl bg-card shadow-card"><table className="w-full border-collapse text-left [&_td]:min-w-40 [&_td]:border-t [&_td]:border-line [&_td]:p-3 [&_td]:align-top [&_th]:sticky [&_th]:left-0 [&_th]:z-10 [&_th]:w-32 [&_th]:min-w-28 [&_th]:bg-card [&_th]:p-3 [&_th]:align-top [&_th]:font-medium [&_th]:text-muted">
        <thead><tr><th><span className="sr-only">Detail</span></th>{rooms.map((r) => <td key={r.id} style={{ borderTop: 0 }}><div className="mb-2 h-24 overflow-hidden rounded-xl"><Cover name={r.cover} type={r.category} label={false} /></div><Link to={`/rooms/${r.id}`} className="link wrap-anywhere" translate="no">{r.title}</Link><br /><button type="button" onClick={() => remove(r.id)} className="mt-1 cursor-pointer text-sm text-muted underline">Remove</button></td>)}</tr></thead>
        <tbody>{ROWS.map(([label, show, value]) => { const values = value ? rooms.map(value) : []; const low = Math.min(...values.filter((x) => x != null)); const differs = values.some((x) => x !== low); return <tr key={label}><th scope="row">{label}</th>{rooms.map((r, i) => <td key={r.id} className={value && differs && values[i] === low ? 'font-bold text-primary' : ''}>{show(r)}{value && differs && values[i] === low && <span className="ml-1.5 rounded bg-sky px-1.5 py-0.5 text-xs font-semibold">Lowest</span>}</td>)}</tr>; })}
          {facilities.map(([slug, name]) => <tr key={slug}><th scope="row">{name}</th>{rooms.map((r) => <td key={r.id}>{r.amenities.some((a) => a.slug === slug) ? 'Yes' : 'No'}</td>)}</tr>)}</tbody></table></div>
      {rooms.length < ids.split(',').filter(Boolean).length && <p className="mt-4 text-muted">A room is no longer listed, so it is not shown.</p>}
    </div>
  );
}
