import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Skeleton } from '@mui/material';
import { Download } from 'lucide-react';
import { Failed } from '../../components/Feedback';
import { useLoad } from '../../hooks/useLoad';
import { admin } from '../../services/api';
import { downloadCsv } from '../../utils/csv';
import { Page } from './parts';

const monthName = (m, style = 'short') => new Date(`${m}-01T00:00`).toLocaleDateString('en-IN', style === 'short' ? { month: 'short' } : { month: 'long', year: 'numeric' });
// A round top value that splits into whole steps.
const scale = (max) => { const unit = 10 ** Math.floor(Math.log10(Math.max(1, max))); const step = [1, 2, 5, 10].map((n) => n * unit).find((s) => s * 2 >= max) ?? unit * 10; return max <= 2 ? 2 : step * 2; };

function MonthChart({ title, data }) {
  const [active, setActive] = useState(null);
  const top = scale(Math.max(...data.map((d) => d.count)));
  const shown = data[active ?? data.length - 1];
  return (
    <section className="panel"><h2 className="text-lg">{title}</h2><p className="mb-4" aria-live="polite"><strong className="text-2xl">{shown.count}</strong> <span className="text-muted">in {monthName(shown.month, 'long')}</span></p>
      <div className="relative h-44 pl-9" onMouseLeave={() => setActive(null)}>
        {[top, top / 2, 0].map((v, i) => <div key={v} className="absolute right-0 left-0 flex h-0 items-center" style={{ top: `${i * 50}%` }}><span className="w-9 pr-2 text-right text-xs text-muted tabular-nums">{v}</span><span className="h-px flex-1 bg-line" /></div>)}
        <div className="relative flex h-full items-stretch">{data.map((d, i) => (
          <button key={d.month} type="button" onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} onClick={() => setActive(i)} aria-label={`${monthName(d.month, 'long')}: ${d.count}`} className="group flex flex-1 items-end justify-center px-px">
            <span className={`block w-full max-w-6 rounded-t ${active === null || active === i ? 'bg-primary' : 'bg-primary/40'}`} style={{ height: `${(d.count / top) * 100}%` }} /></button>))}</div>
      </div>
      <div className="mt-2 flex pl-9 text-center text-xs text-muted" aria-hidden="true">{data.map((d, i) => <span key={d.month} className={`flex-1 ${i % 2 === 0 ? 'max-sm:invisible' : ''}`}>{monthName(d.month)}</span>)}</div>
    </section>
  );
}

const Stat = ({ label, value }) => <div><dt className="text-sm text-muted">{label}</dt><dd className="text-2xl font-bold text-navy">{value.toLocaleString('en-IN')}</dd></div>;
export default function Dashboard() {
  const { data: d, error, reload } = useLoad(() => admin.get('dashboard'));
  if (error) return <Failed error={error} onRetry={reload} />;
  if (!d) return <div className="grid gap-4"><Skeleton variant="rounded" height={120} /><Skeleton variant="rounded" height={260} /></div>;
  const todo = [['rooms?status=pending', 'Rooms to approve', d.rooms.pending], ['reports?status=open', 'Reports', d.openReports], ['verifications?status=pending', 'Verification requests', d.verifications], ['reviews?status=pending', 'Reviews to check', d.reviews], ['messages?status=new', 'Contact messages', d.messages]].filter(([, , n]) => n > 0);
  const months = d.registrations.map((r, i) => [r.month, r.count, d.vacancies[i].count]);
  return (
    <Page title="Dashboard" action={<Button size="small" variant="outlined" startIcon={<Download size={18} />} onClick={() => downloadCsv('roomvacancy24-months.csv', [['Month', 'New students', 'Rooms published'], ...months])}>Download months (CSV)</Button>}>
      <section className="mb-6"><h2 className="mb-3 text-lg">Waiting for you</h2>{todo.length ? <ul className="flex flex-wrap gap-3">{todo.map(([to, label, n]) => <li key={to}><Link to={`/admin/${to}`} className="flex items-center gap-3 rounded-2xl bg-navy px-5 py-3 font-semibold text-white hover:bg-primary"><span className="text-2xl font-bold">{n}</span>{label}</Link></li>)}</ul> : <p className="panel text-muted">Nothing is waiting.</p>}</section>
      <div className="mb-6 grid gap-5 lg:grid-cols-2"><MonthChart title="New students" data={d.registrations} /><MonthChart title="Rooms published" data={d.vacancies} /></div>
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="panel"><h2 className="mb-4 text-lg">Students</h2><dl className="grid grid-cols-2 gap-4"><Stat label="Registered" value={d.students.total} /><Stat label="Email verified" value={d.students.emailVerified} /><Stat label="ID checked" value={d.students.idVerified} /><Stat label="Suspended" value={d.students.suspended} /></dl></section>
        <section className="panel"><h2 className="mb-4 text-lg">Rooms</h2><dl className="grid grid-cols-2 gap-4"><Stat label="Posted" value={d.rooms.total} /><Stat label="Open now" value={d.rooms.active} /><Stat label="Filled" value={d.rooms.filled} /><Stat label="Reported" value={d.reportedRooms} /></dl></section>
        <section className="panel"><h2 className="mb-4 text-lg">Requests</h2><dl className="grid grid-cols-2 gap-4"><Stat label="Roommate" value={d.roommateRequests} /><Stat label="Room visits" value={d.visitRequests} /></dl></section>
      </div>
      {d.cities.length > 0 && <section className="panel mt-5"><h2 className="mb-3 text-lg">Open rooms by city</h2><ul className="grid gap-x-8 sm:grid-cols-2">{d.cities.map((c) => <li key={c.name} className="flex justify-between border-b border-line py-2"><span>{c.name}</span><strong>{c.rooms}</strong></li>)}</ul></section>}
    </Page>
  );
}
