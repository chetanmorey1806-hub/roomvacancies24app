import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { useApp } from '../context/AppContext';
import { useApiForm } from '../hooks/useApiForm';
import { api } from '../services/api';
import { choices, REASONS } from '../utils/labels';
import { FormError } from './Feedback';
import { Field } from './Fields';

const TITLES = { listing: 'Report this room', user: 'Report this student', message: 'Report this message', review: 'Report this review', post: 'Report this post' };

// target: { type: 'listing' | 'user' | 'message' | 'review', id }
export default function ReportDialog({ target, onClose }) {
  const { notify } = useApp();
  const { control, send, failure, busy } = useApiForm({ defaultValues: { reason: '', details: '' } });
  const submit = send(async (values) => { await api.report({ ...target, ...values }); notify('Report sent. We will check it.'); onClose(); });
  return (
    <Dialog open onClose={busy ? undefined : onClose}><form noValidate onSubmit={submit}>
      <DialogTitle sx={{ fontWeight: 700 }}>{TITLES[target.type]}</DialogTitle>
      <DialogContent><div className="grid gap-5 pt-1">
        <Field control={control} name="reason" label="What is wrong?" required choices={choices(REASONS)} />
        <Field control={control} name="details" label="Tell us more" multiline minRows={3} slotProps={{ htmlInput: { maxLength: 1000 } }} />
        <p className="text-sm text-muted">{target.type === 'message' ? 'Our team will be able to read this one message. ' : ''}The other student is not told who reported.</p><FormError>{failure}</FormError>
      </div></DialogContent>
      <DialogActions sx={{ p: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" variant="contained" loading={busy}>Send report</Button></DialogActions>
    </form></Dialog>
  );
}
