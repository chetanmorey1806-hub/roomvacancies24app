import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Pagination, Skeleton, TextField } from '@mui/material';
import { Image, Search } from 'lucide-react';
import { Failed, FormError } from '../../components/Feedback';
import { Field } from '../../components/Fields';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { useLoad } from '../../hooks/useLoad';
import { admin } from '../../services/api';

export const when = (v) => (v ? new Date(v).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Never');

// A list whose filter, search and page live in the address bar, so Back works and links can be shared.
export function useList(path) {
  const [params, setParams] = useSearchParams();
  const query = Object.fromEntries(params);
  const state = useLoad(() => admin.get(path, query), [path, params.toString()]);
  const set = (updates) => setParams((old) => { const next = new URLSearchParams(old); if (!('page' in updates)) next.delete('page'); for (const [k, v] of Object.entries(updates)) if (v) next.set(k, v); else next.delete(k); return next; }, { replace: true });
  return { ...state, query, set };
}

export const Filter = ({ value = '', options, onChange }) => <div className="flex flex-wrap gap-2" role="group" aria-label="Show">{options.map(([v, label]) => <Chip key={v} label={label} clickable onClick={() => onChange(v)} color={v === value ? 'primary' : 'default'} variant={v === value ? 'filled' : 'outlined'} aria-pressed={v === value} />)}</div>;

export function SearchBox({ value = '', onSearch, label }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return <form role="search" onSubmit={(e) => { e.preventDefault(); onSearch(text.trim()); }} className="flex w-full max-w-md gap-2"><TextField size="small" type="search" label={label} value={text} onChange={(e) => setText(e.target.value)} /><Button type="submit" variant="contained" size="small" aria-label="Search"><Search size={19} /></Button></form>;
}

export const Page = ({ title, children, action }) => <><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl">{title}</h1>{action}</div>{children}</>;

export function Items({ list, empty, children }) {
  const { data, error, reload, loading, set } = list;
  if (error) return <Failed error={error} onRetry={reload} />;
  if (!data) return <div className="grid gap-3">{[1, 2, 3].map((i) => <Skeleton key={i} variant="rounded" height={84} />)}</div>;
  if (!data.items.length) return <p className="panel text-center text-muted">{empty}</p>;
  return <div className={loading ? 'opacity-60' : ''}><ul className="grid gap-3">{data.items.map(children)}</ul>{data.pages > 1 && <Pagination className="mt-6 flex justify-center" count={data.pages} page={data.page} color="primary" onChange={(e, p) => set({ page: String(p) })} />}</div>;
}
export const Item = ({ children }) => <li className="rounded-2xl bg-card p-4 shadow-card sm:px-5">{children}</li>;

// Asks for a reason or note, then runs the action. Errors stay in the dialog.
export function NoteDialog({ title, text, label = 'Reason', button, required, danger, onSend, onClose }) {
  const { control, send, failure, busy } = useApiForm({ defaultValues: { note: '' } });
  return (
    <Dialog open onClose={busy ? undefined : onClose}><form noValidate onSubmit={send(({ note }) => onSend(note.trim()))}><DialogTitle sx={{ fontWeight: 700 }}>{title}</DialogTitle>
      <DialogContent><div className="grid gap-4 pt-1">{text && <p>{text}</p>}<Field control={control} name="note" label={required ? label : `${label} (optional)`} multiline minRows={3} rules={required ? { validate: (v) => v.trim().length >= 5 || 'Enter a reason (at least 5 characters).' } : undefined} slotProps={{ htmlInput: { maxLength: 500 } }} /><FormError>{failure}</FormError></div></DialogContent>
      <DialogActions sx={{ p: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" variant="contained" color={danger ? 'error' : 'primary'} loading={busy}>{button}</Button></DialogActions></form></Dialog>
  );
}

// Loaded only when asked for, because every opening of a private photo is written to the audit log.
export function PrivatePhoto({ path, label }) {
  const { notify } = useApp();
  const [src, setSrc] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  const show = async () => { setBusy(true); try { setSrc(URL.createObjectURL(await admin.photo(path))); } catch (err) { notify(err.message || 'This photo is no longer stored.', 'error'); } finally { setBusy(false); } };
  return src ? <img src={src} alt={label} className="mt-3 max-h-[70dvh] rounded-xl border border-line" /> : <Button size="small" variant="outlined" onClick={show} loading={busy} startIcon={<Image size={18} />}>{label}</Button>;
}

export function useAct(reload) {
  const { notify } = useApp();
  return async (work, done) => { try { await work(); notify(done); reload(); return true; } catch (err) { notify(err.message, 'error'); reload(); return false; } };
}
