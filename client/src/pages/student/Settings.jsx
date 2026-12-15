import { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { Failed, FormError } from '../../components/Feedback';
import { Password, passwordRules, Strength } from '../../components/Fields';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { useLoad } from '../../hooks/useLoad';
import { api, setToken } from '../../services/api';

const LEAVE = {
  deactivate: { title: 'Deactivate account?', text: 'Your profile and rooms are hidden until you log in again.', button: 'Deactivate', run: api.deactivate, done: 'Account deactivated. Log in to bring it back.' },
  delete: { title: 'Delete account for ever?', text: 'Your profile, rooms, photos and saved rooms are removed. This cannot be undone.', button: 'Delete account', run: api.deleteAccount, done: 'Your account has been deleted.' },
};
function LeaveDialog({ kind, onClose }) {
  const { signOut, notify } = useApp();
  const { control, send, failure, busy } = useApiForm({ defaultValues: { password: '' } });
  const { title, text, button, run, done } = LEAVE[kind];
  return (
    <Dialog open onClose={busy ? undefined : onClose}><form noValidate onSubmit={send(async ({ password }) => { await run(password); signOut(); notify(done); })}>
      <DialogTitle sx={{ fontWeight: 700 }}>{title}</DialogTitle><DialogContent><p className="mb-5">{text}</p><Password control={control} name="password" label="Your password" required /><div className="mt-3"><FormError>{failure}</FormError></div></DialogContent>
      <DialogActions sx={{ p: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" variant="contained" color="error" loading={busy}>{button}</Button></DialogActions></form></Dialog>
  );
}

function Blocked() {
  const { notify } = useApp();
  const { data, error, reload, setData } = useLoad(api.blocks);
  if (error) return <Failed error={error} onRetry={reload} />;
  if (!data?.items.length) return null;
  const unblock = async (s) => { try { await api.unblock(s.id); setData((d) => ({ items: d.items.filter((i) => i.id !== s.id) })); notify(`${s.name} is unblocked`); } catch (err) { notify(err.message, 'error'); } };
  return <section className="panel mb-6"><h2 className="mb-3 text-xl">Blocked students</h2><ul className="divide-y divide-line">{data.items.map((s) => <li key={s.id} className="flex items-center justify-between gap-3 py-2"><span className="wrap-anywhere">{s.name}</span><Button size="small" onClick={() => unblock(s)}>Unblock</Button></li>)}</ul></section>;
}

export default function Settings() {
  const { notify } = useApp();
  const [leaving, setLeaving] = useState(null);
  const { control, send, watch, reset, failure, busy } = useApiForm({ defaultValues: { currentPassword: '', password: '' } });
  return (
    <div className="wrap max-w-xl py-8"><h1 className="mb-6">Account settings</h1>
      <form noValidate onSubmit={send(async (values) => { setToken((await api.changePassword(values)).accessToken); reset(); notify('Password changed. Other devices are logged out.'); })} className="panel mb-6 grid gap-5"><h2 className="text-xl">Change password</h2>
        <Password control={control} name="currentPassword" label="Current password" required /><Password control={control} name="password" label="New password" autoComplete="new-password" rules={passwordRules} hint="8 or more characters, with a letter and a number." />
        <Strength value={watch('password')} /><FormError>{failure}</FormError><Button type="submit" variant="contained" loading={busy}>Change password</Button></form>
      <Blocked />
      <section className="panel"><h2 className="mb-1 text-xl">Leave RoomVacancy24</h2><p className="mb-4 text-muted">Deactivate to take a break, or delete everything.</p><div className="flex flex-wrap gap-3"><Button variant="outlined" onClick={() => setLeaving('deactivate')}>Deactivate account</Button><Button variant="outlined" color="error" onClick={() => setLeaving('delete')}>Delete account</Button></div></section>
      {leaving && <LeaveDialog kind={leaving} onClose={() => setLeaving(null)} />}
    </div>
  );
}
