import { useEffect, useState } from 'react';
import { Divider, IconButton, Menu, MenuItem } from '@mui/material';
import { Languages } from 'lucide-react';
import { useLook } from '../context/LookContext';
import { language, LANGUAGES, setLanguage } from '../i18n';

// The browser offers installing once, early, so the offer is kept until the menu is opened.
let offer = null;
const changed = new Set();
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; changed.forEach((f) => f()); });
window.addEventListener('appinstalled', () => { offer = null; changed.forEach((f) => f()); });

export default function LookMenu() {
  const { dark, toggle } = useLook();
  const [anchor, setAnchor] = useState(null);
  const [, refresh] = useState(0);
  useEffect(() => { const f = () => refresh((n) => n + 1); changed.add(f); return () => changed.delete(f); }, []);
  const close = () => setAnchor(null);
  const install = async () => { close(); const e = offer; offer = null; await e.prompt(); refresh((n) => n + 1); };
  return (
    <>
      <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label="Language" aria-haspopup="menu" sx={{ color: 'secondary.main' }}><Languages size={22} /></IconButton>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={close}>
        {Object.entries(LANGUAGES).map(([k, name]) => <MenuItem key={k} selected={k === language} lang={k} translate="no" onClick={() => (k === language ? close() : setLanguage(k))}>{name}</MenuItem>)}
        <Divider /><MenuItem onClick={() => { toggle(); close(); }}>{dark ? 'Light mode' : 'Dark mode'}</MenuItem>{offer && <MenuItem onClick={install}>Install app</MenuItem>}
      </Menu>
    </>
  );
}
