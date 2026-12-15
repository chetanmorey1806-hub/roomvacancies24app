import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Autocomplete, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Skeleton, Tab, Tabs, TextField } from '@mui/material';
import { Confirm, Failed, FormError } from '../../components/Feedback';
import { Check, Field, Password, passwordRules, Strength } from '../../components/Fields';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { useLoad } from '../../hooks/useLoad';
import { admin, setToken } from '../../services/api';
import { Filter, Item, Items, Page, SearchBox, useAct, useList, when } from './parts';

function FormDialog({ title, defaults, button = 'Save', onSend, onClose, children }) {
  const form = useApiForm({ defaultValues: defaults });
  return (
    <Dialog open onClose={form.busy ? undefined : onClose}><form noValidate onSubmit={form.send(onSend)}><DialogTitle sx={{ fontWeight: 700 }}>{title}</DialogTitle><DialogContent><div className="grid gap-5 pt-1">{children(form.control)}<FormError>{form.failure}</FormError></div></DialogContent>
      <DialogActions sx={{ p: 2 }}><Button onClick={onClose} disabled={form.busy}>Cancel</Button><Button type="submit" variant="contained" loading={form.busy}>{button}</Button></DialogActions></form></Dialog>
  );
}

/* Cities, areas, colleges and room types */
const KINDS = { cities: ['Cities', 'city'], areas: ['Areas', 'area'], colleges: ['Colleges', 'college'], categories: ['Room types', 'room type'] };
function PickPlace({ kind, cityId, label, exclude, onPick, value }) {
  const [q, setQ] = useState('');
  const { data } = useLoad(() => admin.get(`lists/${kind}`, { q, cityId }), [kind, q, cityId]);
  return <Autocomplete options={(data?.items ?? []).filter((i) => i.id !== exclude)} value={value} filterOptions={(x) => x} getOptionLabel={(o) => o.name ?? ''} isOptionEqualToValue={(a, b) => a.id === b.id} onInputChange={(e, v, why) => why === 'input' && setQ(v)} onChange={(e, v) => onPick(v)} renderInput={(p) => <TextField {...p} label={label} />} />;
}
function PlaceForm({ kind, item, onClose, onDone }) {
  const [city, setCity] = useState(item?.cityId ? { id: item.cityId, name: item.city } : null);
  const values = { name: item?.name ?? '', state: item?.state ?? 'Maharashtra', lat: item?.lat ?? '', lng: item?.lng ?? '', emailDomain: item?.emailDomain ?? '', sortOrder: item?.sortOrder ?? 0, isActive: item ? Boolean(item.isActive) : true };
  return (
    <FormDialog title={`${item ? 'Edit' : 'Add'} ${KINDS[kind][1]}`} defaults={values} onClose={onClose} onSend={async (v) => { const body = { ...v, cityId: city?.id ?? null }; await (item ? admin.put(`lists/${kind}/${item.id}`, body) : admin.post(`lists/${kind}`, body)); onDone(); }}>
      {(control) => <><Field control={control} name="name" label="Name" required />
        {kind === 'cities' && <><Field control={control} name="state" label="State" /><div className="grid grid-cols-2 gap-3"><Field control={control} name="lat" label="Latitude" /><Field control={control} name="lng" label="Longitude" /></div><p className="text-sm text-muted">The map opens here when a student picks this city.</p></>}
        {(kind === 'areas' || kind === 'colleges') && <PickPlace kind="cities" label="City" value={city} onPick={setCity} />}
        {kind === 'colleges' && <Field control={control} name="emailDomain" label="College email domain" hint="For example coep.ac.in. Students of this college can then verify only with this domain." />}
        {kind === 'categories' && <><Field control={control} name="sortOrder" label="Position in the list" type="number" /><Check control={control} name="isActive" label="Students can choose this type" /></>}</>}
    </FormDialog>
  );
}
function MergeDialog({ kind, item, onClose, onDone }) {
  const [into, setInto] = useState(null);
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); try { await admin.post(`lists/${kind}/${item.id}/merge`, { into: into.id }); onDone(); } catch (err) { setFailure(err.message); setBusy(false); } };
  return <Dialog open onClose={busy ? undefined : onClose}><DialogTitle sx={{ fontWeight: 700 }}>Merge “{item.name}”</DialogTitle><DialogContent><div className="grid gap-4 pt-1"><p>Everything that uses “{item.name}” moves to the one you choose, and “{item.name}” is removed. This cannot be undone.</p><PickPlace kind={kind} cityId={kind === 'areas' ? item.cityId : undefined} exclude={item.id} label="Merge into" value={into} onPick={setInto} /><FormError>{failure}</FormError></div></DialogContent><DialogActions sx={{ p: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button><Button variant="contained" onClick={run} disabled={!into} loading={busy}>Merge</Button></DialogActions></Dialog>;
}
export function Lists() {
  const { kind } = useParams();
  return KINDS[kind] ? <List key={kind} kind={kind} /> : <Failed error={new Error('This list does not exist.')} />;
}
function List({ kind }) {
  const navigate = useNavigate();
  const { notify } = useApp();
  const list = useList(`lists/${kind}`);
  const act = useAct(list.reload);
  const [open, setOpen] = useState(null);
  const done = () => { setOpen(null); notify('Saved'); list.reload(); };
  return (
    <Page title="Cities, colleges and room types" action={<Button variant="contained" onClick={() => setOpen({ edit: true })}>Add {KINDS[kind][1]}</Button>}>
      <Tabs value={kind} onChange={(e, v) => navigate(`/admin/lists/${v}`)} variant="scrollable" sx={{ mb: 3, '& .MuiTab-root': { textTransform: 'none', fontWeight: 700, fontSize: '1rem' } }}>{Object.entries(KINDS).map(([k, [label]]) => <Tab key={k} value={k} label={label} />)}</Tabs>
      <div className="mb-5 grid gap-4"><SearchBox label="Name" value={list.query.q} onSearch={(q) => list.set({ q })} />{kind !== 'categories' && <Filter value={list.query.review ?? ''} onChange={(review) => list.set({ review })} options={[['', 'All'], ['1', 'Typed by students']]} />}</div>
      <Items list={list} empty="Nothing here.">{(i) => (
        <Item key={i.id}><div className="flex flex-wrap items-center gap-x-3 gap-y-2"><div className="min-w-0 flex-1 basis-60"><p className="flex flex-wrap items-center gap-2"><strong className="wrap-anywhere text-navy">{i.name}</strong>{!i.curated && <Chip size="small" color="warning" label="Typed by a student" />}{kind === 'categories' && !i.isActive && <Chip size="small" label="Off" />}</p><p className="text-sm text-muted">{[i.city, i.state, i.emailDomain, `used ${i.uses} times`].filter(Boolean).join(', ')}</p></div>
          {!i.curated && <Button size="small" variant="contained" onClick={() => act(() => admin.put(`lists/${kind}/${i.id}`, { name: i.name, state: i.state, cityId: i.cityId, lat: i.lat, lng: i.lng, emailDomain: i.emailDomain }), 'Name approved')}>Name is correct</Button>}<Button size="small" variant="outlined" onClick={() => setOpen({ edit: true, item: i })}>Edit</Button>{kind !== 'categories' && <Button size="small" variant="outlined" onClick={() => setOpen({ merge: true, item: i })}>Merge</Button>}{i.uses === 0 && <Button size="small" color="error" onClick={() => act(() => admin.remove(`lists/${kind}/${i.id}`), 'Deleted')}>Delete</Button>}</div></Item>)}</Items>
      {open?.edit && <PlaceForm kind={kind} item={open.item} onClose={() => setOpen(null)} onDone={done} />}{open?.merge && <MergeDialog kind={kind} item={open.item} onClose={() => setOpen(null)} onDone={done} />}
    </Page>
  );
}

export function Faq() {
  const list = useList('faq');
  const act = useAct(list.reload);
  const [open, setOpen] = useState(null);
  const item = open?.item;
  return (
    <Page title="Common questions" action={<Button variant="contained" onClick={() => setOpen({})}>Add question</Button>}>
      <Items list={list} empty="No questions yet. They appear on the home page.">{(f) => <Item key={f.id}><p className="flex flex-wrap items-center gap-2"><strong className="text-navy">{f.question}</strong>{!f.isActive && <Chip size="small" label="Hidden" />}</p><p className="my-2 whitespace-pre-wrap">{f.answer}</p><Button size="small" variant="outlined" onClick={() => setOpen({ item: f })}>Edit</Button> <Button size="small" color="error" onClick={() => setOpen({ remove: f })}>Delete</Button></Item>}</Items>
      {open && !open.remove && <FormDialog title={item ? 'Edit question' : 'Add question'} defaults={{ question: item?.question ?? '', answer: item?.answer ?? '', sortOrder: item?.sortOrder ?? 0, isActive: item ? Boolean(item.isActive) : true }} onClose={() => setOpen(null)} onSend={async (v) => { if (await act(() => (item ? admin.put(`faq/${item.id}`, v) : admin.post('faq', v)), 'Saved')) setOpen(null); }}>{(control) => <><Field control={control} name="question" label="Question" required /><Field control={control} name="answer" label="Answer" required multiline minRows={3} /><Field control={control} name="sortOrder" label="Position in the list" type="number" /><Check control={control} name="isActive" label="Show on the home page" /></>}</FormDialog>}
      <Confirm open={Boolean(open?.remove)} title="Delete this question?" confirm="Delete" danger onClose={() => setOpen(null)} onConfirm={async () => { await act(() => admin.remove(`faq/${open.remove.id}`), 'Deleted'); setOpen(null); }}>{open?.remove?.question}</Confirm>
    </Page>
  );
}

export function Announcements() {
  const list = useList('announcements');
  const { notify } = useApp();
  const act = useAct(list.reload);
  const [open, setOpen] = useState(null);
  return (
    <Page title="Announcements" action={<Button variant="contained" onClick={() => setOpen({ write: true })}>Write announcement</Button>}><p className="mb-5 text-muted">An announcement goes to the notifications of every active student. It is not emailed.</p>
      <Items list={list} empty="No announcements yet.">{(a) => <Item key={a.id}><p className="flex flex-wrap items-center gap-2"><strong className="text-navy wrap-anywhere">{a.title}</strong><Chip size="small" label={a.status === 'draft' ? 'Not sent' : 'Sent'} color={a.status === 'draft' ? 'warning' : 'success'} /></p><p className="my-2 whitespace-pre-wrap wrap-anywhere">{a.body}</p>{a.status === 'draft' ? <><Button size="small" variant="contained" onClick={() => setOpen({ send: a })}>Send to all students</Button> <Button size="small" color="error" onClick={() => act(() => admin.remove(`announcements/${a.id}`), 'Deleted')}>Delete</Button></> : <p className="text-sm text-muted">{a.author && `${a.author}, `}{when(a.publishedAt)}</p>}</Item>}</Items>
      {open?.write && <FormDialog title="Write announcement" button="Save draft" defaults={{ title: '', body: '' }} onClose={() => setOpen(null)} onSend={async (v) => { await admin.post('announcements', v); setOpen(null); notify('Draft saved. Check it, then send it.'); list.reload(); }}>{(control) => <><Field control={control} name="title" label="Title" required /><Field control={control} name="body" label="Message" required multiline minRows={4} slotProps={{ htmlInput: { maxLength: 500 } }} /></>}</FormDialog>}
      <Confirm open={Boolean(open?.send)} title="Send to all students?" confirm="Send now" onClose={() => setOpen(null)} onConfirm={async () => { await act(() => admin.post(`announcements/${open.send.id}/publish`), 'Announcement sent'); setOpen(null); }}>“{open?.send?.title}” cannot be changed or taken back after sending.</Confirm>
    </Page>
  );
}

export function AdminSettings() {
  const { data, error, reload } = useLoad(() => admin.get('settings'));
  return <Page title="Settings">{error ? <Failed error={error} onRetry={reload} /> : data ? <SettingsForm data={data} /> : <Skeleton variant="rounded" height={240} />}</Page>;
}
function SettingsForm({ data }) {
  const { notify } = useApp();
  const { control, send, failure, busy } = useApiForm({ defaultValues: data });
  return (
    <form noValidate onSubmit={send(async (v) => { await admin.put('settings', v); notify('Settings saved'); })} className="panel grid max-w-xl gap-5">
      <Check control={control} name="listingApproval" label="Check each room before students can see it" hint="If off, new rooms appear at once. Rooms you rejected always wait for approval. Rooms already open stay open." />
      <Field control={control} name="supportEmail" label="Support email" type="email" hint="Shown on the Contact page. Leave empty to hide." /><Field control={control} name="supportPhone" label="Support phone" hint="Shown on the Contact page. Leave empty to hide." />
      <FormError>{failure}</FormError><Button type="submit" variant="contained" loading={busy} sx={{ justifySelf: 'start' }}>Save settings</Button></form>
  );
}

export function Team() {
  const { user, notify } = useApp();
  const list = useList('team');
  const act = useAct(list.reload);
  const [open, setOpen] = useState(null);
  const change = (m, body, done) => act(() => admin.patch(`team/${m.id}`, body), done);
  return (
    <Page title="Admin team" action={<Button variant="contained" onClick={() => setOpen({ add: true })}>Add person</Button>}><p className="mb-5 max-w-2xl text-muted">Moderators check rooms, reports, verification, reviews and messages, and can suspend students. Admins can also delete accounts and change everything under Website.</p>
      <Items list={list} empty="No one here.">{(m) => <Item key={m.id}><div className="flex flex-wrap items-center gap-3"><div className="min-w-0 flex-1 basis-60"><p className="flex flex-wrap items-center gap-2"><strong className="text-navy">{m.name}</strong><Chip size="small" label={m.role === 'admin' ? 'Admin' : 'Moderator'} color="primary" variant="outlined" />{m.status !== 'active' && <Chip size="small" color="error" label="Access removed" />}</p><p className="text-sm text-muted wrap-anywhere">{m.email}, last login {when(m.lastLoginAt)}</p></div>
        {m.id !== user.id && <><Button size="small" variant="outlined" onClick={() => change(m, { role: m.role === 'admin' ? 'moderator' : 'admin' }, 'Role changed')}>{m.role === 'admin' ? 'Make moderator' : 'Make admin'}</Button><Button size="small" color={m.status === 'active' ? 'error' : 'primary'} onClick={() => (m.status === 'active' ? setOpen({ remove: m }) : change(m, { active: true }, 'Access given back'))}>{m.status === 'active' ? 'Remove access' : 'Give access back'}</Button></>}</div></Item>}</Items>
      {open?.add && <FormDialog title="Add person" button="Send invite" defaults={{ fullName: '', email: '', role: 'moderator' }} onClose={() => setOpen(null)} onSend={async (v) => { const { emailed } = await admin.post('team', v); setOpen(null); notify(emailed ? 'Added. They get an email to choose a password.' : 'Added, but the email could not be sent. They can use Forgot password.', emailed ? 'success' : 'warning'); list.reload(); }}>{(control) => <><Field control={control} name="fullName" label="Name" required /><Field control={control} name="email" label="Email" type="email" required hint="Not the email of a student account." /><Field control={control} name="role" label="Role" choices={[{ value: 'moderator', label: 'Moderator' }, { value: 'admin', label: 'Admin' }]} /></>}</FormDialog>}
      <Confirm open={Boolean(open?.remove)} title={`Remove access for ${open?.remove?.name}?`} confirm="Remove access" danger onClose={() => setOpen(null)} onConfirm={async () => { await change(open.remove, { active: false }, 'Access removed'); setOpen(null); }}>They are logged out now.</Confirm>
    </Page>
  );
}

const detailText = (d) => (d ? Object.entries(typeof d === 'string' ? JSON.parse(d) : d).map(([k, v]) => `${k}: ${v}`).join(', ') : '');
export function Audit() {
  const list = useList('audit');
  return <Page title="Audit log"><Items list={list} empty="Nothing yet.">{(a) => <Item key={a.id}><p><strong className="text-navy">{a.actor ?? 'Deleted account'}</strong> {a.action.replace('.', ': ').replaceAll('_', ' ')}{a.targetId && ` (#${a.targetId})`}</p>{a.details && <p className="wrap-anywhere">{detailText(a.details)}</p>}<p className="text-sm text-muted">{when(a.createdAt)}, from {a.ip}</p></Item>}</Items></Page>;
}

export function AdminAccount() {
  const { user, setUser, notify } = useApp();
  const name = useApiForm({ defaultValues: { fullName: user.fullName } });
  const pass = useApiForm({ defaultValues: { currentPassword: '', password: '' } });
  return (
    <Page title="My account"><div className="grid max-w-xl gap-6">
      <form noValidate onSubmit={name.send(async (v) => { await admin.put('profile', v); setUser({ ...user, ...v }); notify('Name saved'); })} className="panel grid gap-5"><p className="text-muted">{user.email}</p><Field control={name.control} name="fullName" label="Name" required /><FormError>{name.failure}</FormError><Button type="submit" variant="contained" loading={name.busy} sx={{ justifySelf: 'start' }}>Save name</Button></form>
      <form noValidate onSubmit={pass.send(async (v) => { setToken((await admin.put('password', v)).accessToken); pass.reset(); notify('Password changed. Other devices are logged out.'); })} className="panel grid gap-5"><h2 className="text-lg">Change password</h2><Password control={pass.control} name="currentPassword" label="Current password" required /><Password control={pass.control} name="password" label="New password" autoComplete="new-password" rules={passwordRules} /><Strength value={pass.watch('password')} /><FormError>{pass.failure}</FormError><Button type="submit" variant="contained" loading={pass.busy} sx={{ justifySelf: 'start' }}>Change password</Button></form>
    </div></Page>
  );
}
