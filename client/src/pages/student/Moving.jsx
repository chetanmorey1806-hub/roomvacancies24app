import { useState } from 'react';
import { Button, Checkbox, IconButton, Skeleton, Tab, Tabs, TextField } from '@mui/material';
import { ListChecks, Printer, Trash2 } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Empty, Failed } from '../../components/Feedback';
import { useApp } from '../../context/AppContext';
import { useLoad } from '../../hooks/useLoad';
import { api } from '../../services/api';
import { rupees, shortDate, today } from '../../utils/labels';

function Checklist() {
  const { notify } = useApp();
  const { data, error, reload, setData } = useLoad(api.checklist);
  const [text, setText] = useState('');
  if (error) return <Failed error={error} onRetry={reload} />;
  if (!data) return <Skeleton variant="rounded" height={320} />;
  const attempt = async (work) => { try { const d = await work(); if (d?.items) setData(() => d); } catch (err) { notify(err.message, 'error'); reload(); } };
  const tick = (i) => { setData((d) => ({ items: d.items.map((x) => (x.id === i.id ? { ...x, done: !x.done } : x)) })); attempt(() => api.tickItem(i.id, !i.done)); };
  const remove = (i) => { setData((d) => ({ items: d.items.filter((x) => x.id !== i.id) })); attempt(() => api.deleteItem(i.id)); };
  const add = async (e) => { e.preventDefault(); if (!text.trim()) return; await attempt(() => api.addItem(text.trim())); setText(''); };
  if (!data.items.length) return <Empty icon={ListChecks} title="Moving checklist" action={<Button variant="contained" onClick={() => attempt(api.startChecklist)}>Start my checklist</Button>}>We add the usual steps. You can tick, add and delete.</Empty>;
  const done = data.items.filter((i) => i.done).length;
  return (
    <section className="panel"><h2 className="mb-3 text-lg">{done} of {data.items.length} done</h2>
      <ul className="divide-y divide-line">{data.items.map((i) => <li key={i.id} className="flex items-center gap-1"><label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-1"><Checkbox checked={Boolean(i.done)} onChange={() => tick(i)} /><span className={`wrap-anywhere ${i.done ? 'text-muted line-through' : ''}`}>{i.body}</span></label><IconButton onClick={() => remove(i)} aria-label={`Delete: ${i.body}`}><Trash2 size={18} /></IconButton></li>)}</ul>
      <form onSubmit={add} className="mt-4 flex gap-2"><TextField size="small" label="Add a step" value={text} onChange={(e) => setText(e.target.value)} slotProps={{ htmlInput: { maxLength: 150 } }} /><Button type="submit" variant="contained" size="small">Add</Button></form></section>
  );
}

const RULES = ['Rent and bills are paid on time, in the shares written above.', 'Common areas are cleaned in turns.', 'Guests stay overnight only if all roommates agree.', 'It is quiet after 10:30 pm on weekdays.', 'Anyone who leaves gives one month’s notice and helps find a replacement.', 'Damage is paid for by the person who caused it.'];
const AREA = 'w-full rounded-xl border border-line bg-card p-3';
function Agreement() {
  const { user } = useApp();
  const [v, setV] = useState({ names: user.fullName, address: '', from: today(), rent: '', deposit: '', day: '5', rules: RULES.join('\n') });
  const set = (k) => (e) => setV((o) => ({ ...o, [k]: e.target.value }));
  const names = v.names.split('\n').map((n) => n.trim()).filter(Boolean);
  const each = (n) => (names.length ? rupees(Math.round((Number(n) / names.length) * 100) / 100) : '');
  return (
    <div className="grid gap-6"><section className="panel grid gap-5 print:hidden"><div><h2 className="text-lg">Roommate agreement</h2><p className="text-muted">A simple written promise between roommates. Fill it, print it and sign it. It is not saved here.</p></div>
      <p className="rounded-xl bg-sky p-3 text-sm">This does not replace the rent agreement with the owner, which must be registered in Maharashtra. It is not legal advice.</p>
      <TextField label="Roommates, one name per line" multiline minRows={3} value={v.names} onChange={set('names')} /><TextField label="Address of the room" multiline value={v.address} onChange={set('address')} />
      <div className="grid gap-5 sm:grid-cols-2"><TextField type="date" label="Starts on" value={v.from} onChange={set('from')} slotProps={{ inputLabel: { shrink: true } }} /><TextField type="number" label="Rent is due on day" value={v.day} onChange={set('day')} slotProps={{ htmlInput: { min: 1, max: 28 } }} /><TextField type="number" label="Total rent per month (₹)" value={v.rent} onChange={set('rent')} /><TextField type="number" label="Total deposit (₹)" value={v.deposit} onChange={set('deposit')} /></div>
      <TextField label="House rules, one per line" multiline minRows={6} value={v.rules} onChange={set('rules')} /><Button variant="contained" startIcon={<Printer size={19} />} onClick={() => window.print()} disabled={names.length < 2 || !v.address.trim()} sx={{ justifySelf: 'start' }}>Print or save as PDF</Button>{(names.length < 2 || !v.address.trim()) && <p className="-mt-3 text-sm text-muted">Add at least two names and the address.</p>}</section>
      <article className="print-sheet rounded-2xl border border-line bg-white p-7 text-black" translate="no"><h2 className="mb-5 text-center text-2xl text-black">Roommate Agreement</h2>
        <p className="mb-3">This agreement starts on {v.from ? shortDate(v.from) : '____________'} between:</p><ol className="mb-4 list-decimal pl-6">{names.map((n, i) => <li key={i}>{n}</li>)}</ol>
        <p className="mb-4">for the room at: <strong className="whitespace-pre-wrap">{v.address || '____________________'}</strong></p>
        <p className="mb-4">The total rent is {v.rent ? <>{rupees(v.rent)} per month, {each(v.rent)} each</> : '₹________ per month'}, paid by day {v.day || '__'} of each month. The total deposit is {v.deposit ? <>{rupees(v.deposit)}, {each(v.deposit)} each</> : '₹________'}.</p>
        <p className="mb-1 font-bold">House rules</p><ol className="mb-8 list-decimal pl-6">{v.rules.split('\n').filter((r) => r.trim()).map((r, i) => <li key={i}>{r}</li>)}</ol>
        <div className="grid grid-cols-2 gap-x-10 gap-y-12 pt-6">{names.map((n, i) => <p key={i} className="border-t border-black pt-1">{n}<br />Signature and date</p>)}</div></article></div>
  );
}

const TABS = { checklist: ['Checklist', Checklist], agreement: ['Roommate agreement', Agreement] };
export default function Moving() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') in TABS ? params.get('tab') : 'checklist';
  const Current = TABS[tab][1];
  return <div className="wrap max-w-3xl py-8 print:max-w-none print:p-0"><h1 className="mb-3 print:hidden">Moving in</h1><Tabs value={tab} onChange={(e, v) => setParams(v === 'checklist' ? {} : { tab: v }, { replace: true })} className="print:hidden" sx={{ mb: 3, borderBottom: '1px solid var(--color-line)', '& .MuiTab-root': { textTransform: 'none', fontWeight: 700, fontSize: '1rem' } }}>{Object.entries(TABS).map(([k, [label]]) => <Tab key={k} value={k} label={label} />)}</Tabs><Current /></div>;
}
