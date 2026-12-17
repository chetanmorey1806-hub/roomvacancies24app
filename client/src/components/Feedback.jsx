import { useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Skeleton } from '@mui/material';
import { CloudOff, SearchX } from 'lucide-react';

export function Empty({ icon: Icon = SearchX, title, children, action }) {
  return (
    <div className="panel py-12 text-center [animation:rise_.5s_ease_both]">
      <span className="pop relative mx-auto mb-4 grid size-20 place-items-center rounded-full bg-sky text-primary"><span aria-hidden="true" className="absolute inset-0 animate-ping rounded-full bg-primary/10 [animation-duration:2.5s]" /><Icon className="floaty size-9" aria-hidden="true" /></span>
      <h2 className="text-xl">{title}</h2>
      <p className="mx-auto mt-1 mb-5 max-w-md text-muted">{children}</p>
      {action}
    </div>
  );
}
export const Failed = ({ error, onRetry }) => (
  <Empty icon={CloudOff} title="This did not load" action={onRetry && <Button variant="contained" onClick={onRetry}>Try again</Button>}>{error.message}</Empty>
);
export const FormError = ({ children }) => (children ? <Alert severity="error">{children}</Alert> : null);

export const CardSkeletons = ({ count = 6 }) => (
  <div className="cards" aria-label="Loading rooms">
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="rounded-2xl bg-card p-3 shadow-card"><Skeleton variant="rounded" height={170} /><Skeleton height={34} sx={{ mt: 1 }} /><Skeleton width="60%" /><Skeleton width="40%" height={30} /></div>
    ))}
  </div>
);

export function Confirm({ open, title, children, confirm, danger, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); } };
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose}>
      <DialogTitle sx={{ fontWeight: 700 }}>{title}</DialogTitle>
      <DialogContent>{children}</DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" color={danger ? 'error' : 'primary'} onClick={run} loading={busy}>{confirm}</Button>
      </DialogActions>
    </Dialog>
  );
}
