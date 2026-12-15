import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { useApp } from '../context/AppContext';
import { useApiForm } from '../hooks/useApiForm';
import { api } from '../services/api';
import { Field } from './Fields';
import { FormError } from './Feedback';

const pad = (n) => String(n).padStart(2, '0');
const local = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const VisitTime = ({ control }) => (
  <Field control={control} name="visitAt" label="Date and time" type="datetime-local" rules={{ validate: (v) => (!v ? 'Choose a date and time.' : new Date(v) > new Date() || 'Choose a time in the future.') }}
    slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: local(new Date()), max: local(new Date(Date.now() + 89 * 86_400_000)) } }} />
);

export default function RequestDialog({ room, onClose, onSent }) {
  const { user, notify } = useApp();
  const [kind, setKind] = useState('visit');
  const { control, send, failure, busy } = useApiForm({ defaultValues: { visitAt: '', message: '' }, shouldUnregister: false });
  const submit = send(async ({ visitAt, message }) => {
    await api.sendVisit({ listingId: room.id, kind, message, visitAt: kind === 'visit' ? new Date(visitAt).toISOString() : null });
    notify('Request sent');
    onSent();
  });
  return (
    <Dialog open onClose={busy ? undefined : onClose}><form noValidate onSubmit={submit}>
      <DialogTitle sx={{ fontWeight: 700 }}>Contact {room.owner.name}</DialogTitle>
      <DialogContent><div className="grid gap-5 pt-1">
        {!user.emailVerified && <p className="rounded-xl bg-sky p-3"><Link to="/verify-email" state={{ from: `/rooms/${room.id}` }} className="link">Verify your email</Link> before sending a request.</p>}
        <ToggleButtonGroup exclusive fullWidth color="primary" value={kind} onChange={(e, v) => v && setKind(v)} aria-label="Type of request"><ToggleButton value="visit">Visit the room</ToggleButton><ToggleButton value="interest">Just interested</ToggleButton></ToggleButtonGroup>
        {kind === 'visit' && <VisitTime control={control} />}
        <Field control={control} name="message" label="Message (optional)" multiline minRows={3} slotProps={{ htmlInput: { maxLength: 500 } }} />
        <p className="text-sm text-muted">They will see your name, photo and college.</p><FormError>{failure}</FormError>
      </div></DialogContent>
      <DialogActions sx={{ p: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" variant="contained" loading={busy} disabled={!user.emailVerified}>Send request</Button></DialogActions>
    </form></Dialog>
  );
}
