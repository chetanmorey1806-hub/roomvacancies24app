import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge, Button, Checkbox, Chip, Drawer, FormControlLabel, IconButton, MenuItem, Pagination, TextField, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { House, LayoutGrid, List, LocateFixed, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import { CardSkeletons, Empty, Failed } from '../../components/Feedback';
import PageBand from '../../components/PageBand';
import RoomCard from '../../components/RoomCard';
import { useApp } from '../../context/AppContext';
import { useLoad } from '../../hooks/useLoad';
import { api } from '../../services/api';
import { FURNISHING } from '../../utils/labels';

const FILTERS = ['category', 'gender', 'minRent', 'maxRent', 'maxDeposit', 'maxCollegeDistance', 'availableBy', 'furnishing', 'food', 'amenities', 'verified'];
const SORTS = { latest: 'Latest', rent_low: 'Lowest rent', rent_high: 'Highest rent', deposit_low: 'Lowest deposit', nearest: 'Nearest to me' };

function Filters({ params, change, options }) {
  const text = (name, label, props = {}) => <NumberFilter key={name} label={label} value={params.get(name) ?? ''} onCommit={(v) => change({ [name]: v })} {...props} />;
  const toggle = (name, slug) => { const set = new Set((params.get(name) ?? '').split(',').filter(Boolean)); if (!set.delete(slug)) set.add(slug); change({ [name]: [...set].join(',') }); };
  const chips = (name, items) => <div className="flex flex-wrap gap-2">{items.map(({ slug, name: label }) => { const on = (params.get(name) ?? '').split(',').includes(slug); return <Chip key={slug} label={label} onClick={() => toggle(name, slug)} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} aria-pressed={on} />; })}</div>;
  const select = (name, label, items) => <TextField select size="small" label={label} value={params.get(name) ?? ''} onChange={(e) => change({ [name]: e.target.value })}><MenuItem value="">Any</MenuItem>{items.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}</TextField>;
  return (
    <div className="grid gap-5">
      <FormControlLabel control={<Checkbox checked={params.get('verified') === '1'} onChange={(e) => change({ verified: e.target.checked ? '1' : '' })} />} label="Verified rooms only" />
      <fieldset><legend className="mb-2 font-semibold">Room type</legend>{chips('category', options.categories)}</fieldset>
      <div className="grid grid-cols-2 gap-3">{text('minRent', 'Min rent (₹)')}{text('maxRent', 'Max rent (₹)')}</div>
      {text('maxDeposit', 'Max deposit (₹)')}
      {select('gender', 'For', [['male', 'Boys'], ['female', 'Girls']])}
      {select('furnishing', 'Furnishing', Object.entries(FURNISHING))}
      {select('food', 'Food', [['veg', 'Vegetarian'], ['nonveg', 'Non-vegetarian']])}
      <TextField size="small" type="date" label="Available by" value={params.get('availableBy') ?? ''} onChange={(e) => change({ availableBy: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
      {text('maxCollegeDistance', 'Max distance from college (km)')}
      <fieldset><legend className="mb-2 font-semibold">Facilities</legend>{chips('amenities', options.amenities)}</fieldset>
    </div>
  );
}
// Searches when the student leaves the box or presses Enter, not on every digit.
function NumberFilter({ value, onCommit, ...props }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => { const clean = draft && Number(draft) >= 0 ? String(Number(draft)) : ''; if (clean !== value) onCommit(clean); };
  return <TextField size="small" type="number" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} slotProps={{ htmlInput: { min: 0, inputMode: 'numeric' } }} {...props} />;
}

export default function FindRooms() {
  const { options, notify } = useApp();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [drawer, setDrawer] = useState(false);
  const [position, setPosition] = useState(null);
  const [layout, setLayout] = useState('grid');
  useEffect(() => setQ(params.get('q') ?? ''), [params]);

  const sort = params.get('sort') ?? 'latest';
  const key = params.toString();
  const needPosition = sort === 'nearest' && !position;
  const { data, loading, error, reload } = useLoad(() => api.searchRooms({ ...Object.fromEntries(params), ...(position ?? {}), ...(needPosition && { sort: 'latest' }) }), [key, position]);

  const change = (updates) => setParams((old) => {
    const next = new URLSearchParams(old);
    if (!('page' in updates)) next.delete('page');
    for (const [k, v] of Object.entries(updates)) if (v) next.set(k, v); else next.delete(k);
    return next;
  }, { replace: !('page' in updates) });

  const changeSort = (value) => {
    if (value !== 'nearest' || position) return change({ sort: value === 'latest' ? '' : value });
    if (!window.isSecureContext || !navigator.geolocation) return notify('Location needs a secure (https) connection.', 'warning');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setPosition({ lat: coords.latitude, lng: coords.longitude }); change({ sort: 'nearest' }); },
      () => notify('Location is blocked or unavailable.', 'warning'), { timeout: 12000 },
    );
  };
  const count = FILTERS.filter((f) => params.get(f)).length;
  const clear = () => { setParams({}); setDrawer(false); };
  const filters = <Filters params={params} change={change} options={options} />;

  return (
    <>
      <PageBand title="Find a room">
        <form role="search" onSubmit={(e) => { e.preventDefault(); change({ q: q.trim() }); }} className="mt-4 flex max-w-2xl items-center gap-2 rounded-2xl bg-card p-2 pl-4 text-ink focus-within:outline-3 focus-within:outline-[#8fc0fb]">
          <MapPin className="shrink-0 text-primary" size={22} aria-hidden="true" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="City, area, PIN code or college" placeholder="City, area, PIN code or college" className="min-w-0 flex-1 py-2 outline-none placeholder:text-muted" />
          <Button type="submit" variant="contained" aria-label="Search" sx={{ minWidth: 50, px: 1.5 }}><Search size={21} /></Button>
        </form></PageBand>

      <div className="wrap grid gap-7 py-7 lg:grid-cols-[300px_1fr]">
        <aside className="panel hidden self-start lg:block" aria-label="Filters"><div className="mb-4 flex h-10 items-center justify-between"><h2 className="text-lg">Filters</h2>{count > 0 && <Button size="small" onClick={clear}>Clear</Button>}</div>{filters}</aside>
        <div className="min-w-0">
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <p role="status" className="mr-auto font-semibold">{data && !loading ? `${data.total} ${data.total === 1 ? 'room' : 'rooms'}` : ''}</p>
            <Badge badgeContent={count} color="primary" sx={{ display: { lg: 'none' } }}><Button variant="outlined" size="small" startIcon={<SlidersHorizontal size={18} />} onClick={() => setDrawer(true)}>Filters</Button></Badge>
            <TextField select size="small" label="Sort by" value={needPosition ? 'latest' : sort in SORTS ? sort : 'latest'} onChange={(e) => changeSort(e.target.value)} sx={{ width: 165 }}>{Object.entries(SORTS).map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}</TextField>
            <ToggleButtonGroup exclusive size="small" value={layout} onChange={(e, v) => v && setLayout(v)} sx={{ display: { xs: 'none', sm: 'flex' } }}><ToggleButton value="grid" aria-label="Grid view"><LayoutGrid size={20} /></ToggleButton><ToggleButton value="list" aria-label="List view"><List size={20} /></ToggleButton></ToggleButtonGroup>
          </div>
          {sort === 'nearest' && position && <p className="mb-4 flex items-center gap-2 text-sm text-muted"><LocateFixed size={17} /> Distances are approximate, measured in a straight line from you.</p>}
          {error ? <Failed error={error} onRetry={reload} /> : loading && !data ? <CardSkeletons /> : data.items.length ? (
            <div className={loading ? 'opacity-60' : ''}>
              <div className={layout === 'grid' ? 'cards' : 'grid gap-5'}>{data.items.map((room) => <RoomCard key={room.id} room={room} list={layout === 'list'} />)}</div>
              {data.pages > 1 && <Pagination className="mt-8 flex justify-center" count={data.pages} page={data.page} color="primary" onChange={(e, p) => { change({ page: String(p) }); window.scrollTo(0, 0); }} />}
            </div>
          ) : key ? <Empty title="No rooms match" action={<Button variant="contained" onClick={clear}>Clear search and filters</Button>}>Try a nearby area, a higher rent or fewer facilities.</Empty>
            : <Empty icon={House} title="No rooms posted yet" action={<Button component={Link} to="/post" variant="contained">Post a room</Button>}>Have a free bed? Be the first to post it.</Empty>}
        </div>
      </div>

      <Drawer anchor="bottom" open={drawer} onClose={() => setDrawer(false)} slotProps={{ paper: { sx: { borderRadius: '20px 20px 0 0', maxHeight: '88dvh' } } }}>
        <div className="flex items-center justify-between px-5 pt-4"><h2 className="text-xl">Filters</h2><IconButton onClick={() => setDrawer(false)} aria-label="Close filters"><X /></IconButton></div>
        <div className="overflow-y-auto px-5 py-4">{filters}</div>
        <div className="grid grid-cols-2 gap-3 border-t border-line p-4"><Button variant="outlined" onClick={clear}>Clear</Button><Button variant="contained" onClick={() => setDrawer(false)}>Show {data?.total ?? ''} rooms</Button></div>
      </Drawer>
    </>
  );
}
