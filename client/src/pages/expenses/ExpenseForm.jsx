import { useState } from 'react';
import { Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, TextField, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { FormError } from '../../components/Feedback';
import { Field } from '../../components/Fields';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { api } from '../../services/api';
import { choices, EXPENSE, rupees, today } from '../../utils/labels';

function nextMonth(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
}
const equal = (shares) => Math.max(...shares) - Math.min(...shares) < 0.011;

export default function ExpenseForm({ item, again, roommates, onClose, onSaved }) {
  const { user } = useApp();
  const people = new Map([[user.id, user.fullName], ...(item?.shares ?? []).map((s) => [s.id, s.name]), ...(item ? [[item.paidBy.id, item.paidBy.name]] : []), ...roommates.map((r) => [r.id, r.name])]);
  const date = (v) => (again ? nextMonth(v) : v ?? '');
  const { control, send, watch, failure, setFailure, busy } = useApiForm({ defaultValues: { title: item?.title ?? '', category: item?.category ?? 'grocery', amount: item?.amount ?? '', spentOn: item ? date(item.spentOn) : today(), dueOn: date(item?.dueOn), paidBy: item?.paidBy.id ?? user.id } });
  const [split, setSplit] = useState(item && !equal(item.shares.map((s) => s.share)) ? 'custom' : 'equal');
  const [shares, setShares] = useState(() => Object.fromEntries((item?.shares ?? [{ id: user.id, share: '' }, ...roommates.map((r) => ({ id: r.id, share: '' }))]).map((s) => [s.id, String(s.share)])));
  const chosen = Object.keys(shares).map(Number);
  const amount = Number(watch('amount')) || 0;
  const left = Math.round(amount * 100 - chosen.reduce((sum, id) => sum + Math.round(Number(shares[id] || 0) * 100), 0)) / 100;
  const toggle = (id) => setShares((old) => { const next = { ...old }; if (id in next) delete next[id]; else next[id] = ''; return next; });
  const submit = send(async (v) => {
    if (!chosen.length) return setFailure('Choose who shares this.');
    if (split === 'custom' && left !== 0) return setFailure('The shares must add up to the total.');
    await api.saveExpense(again ? null : item?.id, { ...v, split, participants: chosen.map((id) => ({ userId: id, ...(split === 'custom' && { share: shares[id] || 0 }) })) });
    onSaved();
  });
  return (
    <Dialog open onClose={busy ? undefined : onClose} maxWidth="sm"><form noValidate onSubmit={submit}><DialogTitle sx={{ fontWeight: 700 }}>{item && !again ? 'Edit expense' : 'Add expense'}</DialogTitle>
      <DialogContent><div className="grid gap-5 pt-1 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field control={control} name="title" label="What was it for?" required /></div>
        <Field control={control} name="amount" label="Total (₹)" type="number" required /><Field control={control} name="category" label="Type" choices={choices(EXPENSE)} />
        <Field control={control} name="paidBy" label="Who paid?" choices={[...people].map(([value, label]) => ({ value, label: value === user.id ? 'You' : label }))} /><Field control={control} name="spentOn" label="Date" type="date" required />
        <div className="sm:col-span-2"><Field control={control} name="dueOn" label="Pay back by (optional)" type="date" hint="We remind your roommates the day before." /></div>
        <fieldset className="sm:col-span-2"><legend className="mb-2 font-semibold">Shared by</legend>
          <ToggleButtonGroup exclusive fullWidth size="small" color="primary" value={split} onChange={(e, v) => v && setSplit(v)} sx={{ mb: 1.5 }}><ToggleButton value="equal">Split equally</ToggleButton><ToggleButton value="custom">Enter each share</ToggleButton></ToggleButtonGroup>
          {[...people].map(([id, name]) => <div key={id} className="flex min-h-12 items-center justify-between gap-3"><FormControlLabel control={<Checkbox checked={id in shares} onChange={() => toggle(id)} />} label={<span translate={id === user.id ? undefined : 'no'}>{id === user.id ? 'You' : name}</span>} />{id in shares && (split === 'custom' ? <TextField size="small" type="number" label="₹" value={shares[id]} onChange={(e) => setShares((o) => ({ ...o, [id]: e.target.value }))} slotProps={{ htmlInput: { min: 0, step: 'any', 'aria-label': `Share of ${name}` } }} sx={{ width: 120 }} /> : amount > 0 && <span className="text-muted">{rupees(Math.round((amount / chosen.length) * 100) / 100)}</span>)}</div>)}
          {split === 'custom' && amount > 0 && <p className={left === 0 ? 'text-muted' : 'font-semibold text-danger'} role="status">{left === 0 ? 'The shares add up.' : left > 0 ? `${rupees(left)} still to share` : `${rupees(-left)} too much`}</p>}</fieldset>
        <div className="sm:col-span-2 empty:hidden"><FormError>{failure}</FormError></div></div></DialogContent>
      <DialogActions sx={{ p: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" variant="contained" loading={busy}>Save expense</Button></DialogActions></form></Dialog>
  );
}
