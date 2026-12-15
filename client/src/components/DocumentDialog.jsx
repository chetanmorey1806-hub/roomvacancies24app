import { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { ImageUp } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { shrinkPhoto } from '../utils/shrink';
import { FormError } from './Feedback';

// Sends one private photo for checking. `kind` is 'student_id' or 'listing'.
export default function DocumentDialog({ kind, room, onClose, onSent }) {
  const { notify } = useApp();
  const [photo, setPhoto] = useState(null);
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const choose = async (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (!file) return;
    setFailure('');
    try { const blob = await shrinkPhoto(file); if (photo) URL.revokeObjectURL(photo.src); setPhoto({ blob, src: URL.createObjectURL(blob) }); } catch { setFailure('That photo could not be opened. Use a JPG or PNG.'); }
  };
  const send = async () => {
    setBusy(true);
    setFailure('');
    try { await api.requestCheck(kind, photo.blob, room?.id); notify('Sent. We will tell you the result.'); onSent(); } catch (err) { setFailure(err.message); setBusy(false); }
  };
  return (
    <Dialog open onClose={busy ? undefined : onClose}><DialogTitle sx={{ fontWeight: 700 }}>{kind === 'listing' ? 'Verify this room' : 'Verify your student ID'}</DialogTitle>
      <DialogContent><div className="grid gap-4">
        <p>{kind === 'listing' ? 'Add a photo of a rent agreement, electricity bill or owner’s letter that shows this address.' : 'Add a clear photo of your college ID card. Your name and college must be readable.'}</p>
        <p className="rounded-xl bg-sky p-3 text-sm">Cover Aadhaar, PAN and bank numbers before you take the photo. Only our team can open it, and we delete it as soon as we decide.</p>
        {photo && <img src={photo.src} alt="Your document" className="max-h-64 w-full rounded-xl border border-line object-contain" />}
        <Button component="label" variant="outlined" startIcon={<ImageUp size={19} />}>{photo ? 'Choose another photo' : 'Choose a photo'}<input type="file" accept="image/*" onChange={choose} className="sr-only" /></Button>
        <FormError>{failure}</FormError></div></DialogContent>
      <DialogActions sx={{ p: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button><Button variant="contained" onClick={send} disabled={!photo} loading={busy}>Send for checking</Button></DialogActions></Dialog>
  );
}
