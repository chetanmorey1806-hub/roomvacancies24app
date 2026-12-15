import { useState } from 'react';
import { Button, IconButton, TextField } from '@mui/material';
import { Plus, X } from 'lucide-react';
import { rupees } from '../../utils/labels';

const num = (v) => Math.max(0, Number(v) || 0);
const cents = (n) => Math.round(n * 100) / 100;
export default function Split() {
  const [bills, setBills] = useState({ rent: '', deposit: '', power: '' });
  const [people, setPeople] = useState([{ key: 1, name: '', days: '30' }, { key: 2, name: '', days: '30' }]);
  const set = (k) => (e) => setBills((b) => ({ ...b, [k]: e.target.value }));
  const change = (key, part) => setPeople((p) => p.map((x) => (x.key === key ? { ...x, ...part } : x)));
  const days = people.reduce((sum, p) => sum + num(p.days), 0);
  const of = (p) => ({ rent: cents(num(bills.rent) / people.length), deposit: cents(num(bills.deposit) / people.length), power: days ? cents((num(bills.power) * num(p.days)) / days) : 0 });
  const input = (k, label) => <TextField type="number" label={label} value={bills[k]} onChange={set(k)} slotProps={{ htmlInput: { min: 0, inputMode: 'decimal' } }} />;
  return (
    <div className="grid gap-5"><section className="panel"><h2 className="mb-4 text-lg">Totals for the whole room</h2><div className="grid gap-4 sm:grid-cols-3">{input('rent', 'Rent (₹)')}{input('deposit', 'Deposit (₹)')}{input('power', 'Electricity bill (₹)')}</div></section>
      <section className="panel"><h2 className="mb-1 text-lg">Roommates</h2><p className="mb-4 text-muted">Rent and deposit are split equally. Electricity is split by the days each person stayed.</p>
        <ul className="grid gap-4">{people.map((p, i) => { const s = of(p); return (
          <li key={p.key} className="rounded-xl bg-page p-3"><div className="flex items-center gap-2"><TextField size="small" label={`Person ${i + 1}`} value={p.name} onChange={(e) => change(p.key, { name: e.target.value })} /><TextField size="small" type="number" label="Days" value={p.days} onChange={(e) => change(p.key, { days: e.target.value })} slotProps={{ htmlInput: { min: 0, max: 366 } }} sx={{ width: 110 }} />{people.length > 1 && <IconButton onClick={() => setPeople((o) => o.filter((x) => x.key !== p.key))} aria-label={`Remove person ${i + 1}`}><X size={19} /></IconButton>}</div>
            <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1"><span>Rent <strong>{rupees(s.rent)}</strong></span><span>Deposit <strong>{rupees(s.deposit)}</strong></span><span>Electricity <strong>{rupees(s.power)}</strong></span><span className="text-primary">Monthly <strong>{rupees(cents(s.rent + s.power))}</strong></span></p></li>); })}</ul>
        {people.length < 12 && <Button startIcon={<Plus size={19} />} onClick={() => setPeople((p) => [...p, { key: Math.max(...p.map((x) => x.key)) + 1, name: '', days: '30' }])} sx={{ mt: 2 }}>Add person</Button>}<p className="mt-3 text-sm text-muted">This calculator does not save anything. To keep a record, add an expense.</p></section></div>
  );
}
