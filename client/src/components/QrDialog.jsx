import { useEffect, useState } from 'react';
import { Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import QRCode from 'qrcode';

export default function QrDialog({ room, url, onClose }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => { QRCode.toDataURL(url, { width: 640, margin: 2, color: { dark: '#082b70', light: '#ffffff' } }).then(setSrc, () => setFailed(true)); }, [url]);
  return <Dialog open onClose={onClose}><DialogTitle sx={{ fontWeight: 700 }}>QR code</DialogTitle><DialogContent><div className="grid justify-items-center gap-3 text-center">{src ? <img src={src} alt="QR code that opens this room" className="w-full max-w-64 rounded-xl border border-line" /> : failed ? <p>The QR code could not be made.</p> : <CircularProgress />}<p className="font-semibold wrap-anywhere" translate="no">{room.title}</p><p className="text-sm text-muted">Print it for a notice board. Students scan it, log in and see the room.</p></div></DialogContent><DialogActions sx={{ p: 2 }}><Button onClick={onClose}>Close</Button><Button variant="contained" component="a" href={src || undefined} download={`${room.id}.png`} disabled={!src}>Download</Button></DialogActions></Dialog>;
}
