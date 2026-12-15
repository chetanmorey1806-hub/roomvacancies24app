import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Chip, Skeleton, Tab, Tabs, TextField } from '@mui/material';
import { Download, ReceiptText } from 'lucide-react';
import { Confirm, Empty, Failed } from '../../components/Feedback';
import Person from '../../components/Person';
import { useApp } from '../../context/AppContext';
import { useLiveEvent } from '../../context/LiveContext';
import { useLoad } from '../../hooks/useLoad';
import { api } from '../../services/api';
import { downloadCsv } from '../../utils/csv';
import { t } from '../../i18n';
import { EXPENSE, rupees, shortDate, today } from '../../utils/labels';
import Budget from './Budget';
import ExpenseForm from './ExpenseForm';
import Split from './Split';

function Book() {
  const { user, notify } = useApp();
  const [month, setMonth] = useState(today().slice(0, 7));
  const { data, error, loading, reload } = useLoad(() => api.expenses(month), [month]);
  const [open, setOpen] = useState(null);
  useLiveEvent('notification', reload);
  if (error) return <Failed error={error} onRetry={reload} />;
  if (!data) return <div className="grid gap-4"><Skeleton variant="rounded" height={120} /><Skeleton variant="rounded" height={220} /></div>;
  const act = async (work, done) => { try { await work(); notify(done); } catch (err) { notify(err.message, 'error'); } reload(); };
  const download = () => downloadCsv(`expenses-${month || 'all'}.csv`, [['Date', 'Name', 'Category', 'Total', 'Paid by', 'My share', 'My share paid', 'Shared with'], ...data.items.map((e) => { const s = e.shares.find((x) => x.id === user.id); return [e.spentOn, e.title, EXPENSE[e.category], e.amount, e.paidBy.name, s?.share ?? 0, s ? (s.paid ? 'Yes' : 'No') : '', e.shares.map((x) => `${x.name} ${x.share}`).join('; ')]; })]);
  const { summary } = data;
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3"><TextField type="month" size="small" label="Month" value={month} onChange={(e) => setMonth(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} sx={{ width: 180 }} />{month && <Button size="small" onClick={() => setMonth('')}>Show all</Button>}
        <div className="ml-auto flex gap-2">{data.items.length > 0 && <Button size="small" variant="outlined" startIcon={<Download size={18} />} onClick={download}>Download</Button>}<Button size="small" variant="contained" onClick={() => setOpen({ form: true })}>Add expense</Button></div></div>
      <div className="mb-6 grid items-start gap-5 md:grid-cols-2">
        <section className="panel"><h2 className="mb-1 text-lg">{month ? 'This month' : 'All time'}</h2><p className="text-3xl font-bold text-primary">{rupees(summary.myShare)}</p><p className="mb-3 text-muted">your share of {rupees(summary.total)}. You paid {rupees(summary.iPaid)}.</p>
          <ul>{summary.byCategory.map((c) => <li key={c.category} className="mb-2"><span className="flex justify-between"><span>{EXPENSE[c.category]}</span><strong>{rupees(c.amount)}</strong></span><span className="mt-0.5 block h-1.5 rounded-full bg-sky"><span className="block h-full rounded-full bg-primary" style={{ width: `${(c.amount / summary.myShare) * 100}%` }} /></span></li>)}</ul></section>
        <div className="grid gap-5">
          <section className="panel"><h2 className="mb-2 text-lg">Who owes whom</h2>{data.balances.length ? <ul className="divide-y divide-line">{data.balances.map((b) => <li key={b.id} className="flex items-center gap-3 py-2.5"><Person name={b.name} photo={b.photo} size={38} /><p className="min-w-0 flex-1"><span className="wrap-anywhere" translate="no">{b.name}</span> <span>{b.amount >= 0 ? 'owes you' : 'gets from you'}</span><strong className="block">{rupees(Math.abs(b.amount))}</strong></p><Button size="small" variant="outlined" onClick={() => setOpen({ settle: b })}>Settle up</Button></li>)}</ul> : <p className="text-muted">Nothing is open. You are all settled.</p>}</section>
          {data.due.length > 0 && <section className="panel"><h2 className="mb-2 text-lg">To pay</h2><ul className="divide-y divide-line">{data.due.map((d) => <li key={d.id} className="flex justify-between gap-3 py-2.5"><span className="min-w-0"><strong className="block wrap-anywhere" translate="no">{d.title}</strong><span className={d.dueOn < today() ? 'text-sm font-semibold text-danger' : 'text-sm text-muted'}>{d.dueOn < today() ? 'Was due' : 'Due'} {shortDate(d.dueOn)}</span></span><strong>{rupees(d.share)}</strong></li>)}</ul></section>}
        </div>
      </div>
      {data.items.length ? <ul className={`grid gap-4 ${loading ? 'opacity-60' : ''}`}>{data.items.map((e) => (
        <li key={e.id} className="panel"><div className="flex items-start justify-between gap-4"><div className="min-w-0"><h3 className="wrap-anywhere" translate="no">{e.title}</h3><p className="text-sm text-muted">{EXPENSE[e.category]}, {shortDate(e.spentOn)}. <span>Paid by</span> <span translate="no">{e.paidBy.id === user.id ? t('you') : e.paidBy.name}</span>{e.dueOn && <>. <span>Due</span> {shortDate(e.dueOn)}</>}</p></div><strong className="text-xl text-navy">{rupees(e.amount)}</strong></div>
          <ul className="mt-3 flex flex-wrap gap-2">{e.shares.map((s) => { const payer = s.id === e.paidBy.id; const can = !payer && [s.id, e.paidBy.id].includes(user.id); return <li key={s.id} className="flex items-center gap-2 rounded-xl bg-page px-3 py-1.5"><span><span translate="no">{s.id === user.id ? t('You') : s.name}</span> <strong>{rupees(s.share)}</strong></span>{!payer && <Chip size="small" label={s.paid ? 'Paid' : 'Not paid'} color={s.paid ? 'success' : 'warning'} />}{can && <button type="button" className="link cursor-pointer text-sm" onClick={() => act(() => api.setSharePaid(e.id, s.id, !s.paid), s.paid ? 'Marked as not paid' : 'Marked as paid')}>{s.paid ? 'Undo' : 'Mark paid'}</button>}</li>; })}</ul>
          {e.mine && <div className="mt-3 -ml-1 flex flex-wrap gap-1"><Button size="small" onClick={() => setOpen({ form: true, item: e })}>Edit</Button><Button size="small" onClick={() => setOpen({ form: true, item: e, again: true })}>Add again next month</Button><Button size="small" color="error" onClick={() => setOpen({ remove: e })}>Delete</Button></div>}</li>))}</ul>
        : <Empty icon={ReceiptText} title="No expenses yet" action={<Button variant="contained" onClick={() => setOpen({ form: true })}>Add expense</Button>}>Add rent, groceries or a bill and split it with your roommates.</Empty>}
      {data.roommates.length === 0 && <p className="mt-5 text-muted">To split with a roommate, connect first: <Link to="/roommates" className="link">send a roommate request</Link>, or select a visitor of your room as roommate in <Link to="/requests" className="link">Requests</Link>.</p>}
      {open?.form && <ExpenseForm item={open.item} again={open.again} roommates={data.roommates} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); notify('Expense saved'); reload(); }} />}
      <Confirm open={Boolean(open?.remove)} title="Delete this expense?" confirm="Delete" danger onClose={() => setOpen(null)} onConfirm={async () => { await act(() => api.deleteExpense(open.remove.id), 'Expense deleted'); setOpen(null); }}>It is removed for everyone who shares it.</Confirm>
      <Confirm open={Boolean(open?.settle)} title="Settle up?" confirm="Mark as paid" onClose={() => setOpen(null)} onConfirm={async () => { await act(() => api.settle(open.settle.id), 'Settled'); setOpen(null); }}>This marks every open share between you and {open?.settle?.name} as paid. RoomVacancy24 does not move money. Pay each other first.</Confirm>
    </>
  );
}

const TABS = { book: ['Expenses', Book], split: ['Split calculator', Split], budget: ['My budget', Budget] };
export default function Expenses() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') in TABS ? params.get('tab') : 'book';
  const Current = TABS[tab][1];
  return (
    <div className="wrap max-w-4xl py-8"><h1 className="mb-3">Money</h1>
      <Tabs value={tab} onChange={(e, v) => setParams(v === 'book' ? {} : { tab: v }, { replace: true })} variant="fullWidth" sx={{ mb: 3, maxWidth: 560, borderBottom: '1px solid var(--color-line)', '& .MuiTab-root': { textTransform: 'none', fontWeight: 700, fontSize: '1rem', px: 1 } }}>{Object.entries(TABS).map(([k, [label]]) => <Tab key={k} value={k} label={label} />)}</Tabs>
      <Current />
    </div>
  );
}
