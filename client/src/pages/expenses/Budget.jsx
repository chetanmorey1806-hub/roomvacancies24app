import { Button, Skeleton } from '@mui/material';
import { Failed, FormError } from '../../components/Feedback';
import { Field } from '../../components/Fields';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { useLoad } from '../../hooks/useLoad';
import { api } from '../../services/api';
import { rupees } from '../../utils/labels';

const PARTS = [['rent', 'Rent (₹)'], ['food', 'Food (₹)'], ['travel', 'Travel (₹)'], ['bills', 'Electricity, Wi-Fi, phone (₹)'], ['study', 'Books and fees (₹)'], ['other', 'Other (₹)']];
function BudgetForm({ budget }) {
  const { user, notify } = useApp();
  const start = budget ?? { rent: user.monthlyBudget };
  const { control, send, watch, failure, busy } = useApiForm({ defaultValues: Object.fromEntries(['moneyIn', ...PARTS.map(([k]) => k)].map((k) => [k, start[k] || ''])) });
  const v = watch();
  const total = PARTS.reduce((sum, [k]) => sum + (Number(v[k]) || 0), 0);
  const left = (Number(v.moneyIn) || 0) - total;
  return (
    <form noValidate onSubmit={send(async (values) => { await api.saveBudget(values); notify('Budget saved'); })} className="panel grid gap-5"><div><h2 className="text-lg">Plan one month</h2><p className="text-muted">Only you can see this.</p></div>
      <Field control={control} name="moneyIn" label="Money you get each month (₹)" type="number" /><div className="grid gap-5 sm:grid-cols-2">{PARTS.map(([k, label]) => <Field key={k} control={control} name={k} label={label} type="number" />)}</div>
      <p className="rounded-xl bg-sky p-4" role="status">Spending <strong>{rupees(total)}</strong>. {Number(v.moneyIn) > 0 && (left >= 0 ? <span>Left over <strong>{rupees(left)}</strong></span> : <span className="text-danger">Short by <strong>{rupees(-left)}</strong></span>)}</p>
      <FormError>{failure}</FormError><Button type="submit" variant="contained" loading={busy} sx={{ justifySelf: 'start' }}>Save budget</Button></form>
  );
}
export default function Budget() {
  const { data, error, reload } = useLoad(api.budget);
  return error ? <Failed error={error} onRetry={reload} /> : data ? <BudgetForm budget={data.budget} /> : <Skeleton variant="rounded" height={320} />;
}
