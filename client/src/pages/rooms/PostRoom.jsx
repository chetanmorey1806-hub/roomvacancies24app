import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Chip } from '@mui/material';
import { LocateFixed, MailWarning } from 'lucide-react';
import { Controller } from 'react-hook-form';
import { Empty, Failed, FormError } from '../../components/Feedback';
import { Check, Field, Suggest } from '../../components/Fields';
import MediaPicker from '../../components/MediaPicker';
import RoomMap from '../../components/RoomMap';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { useLoad } from '../../hooks/useLoad';
import { Loading } from '../../layouts/SiteLayout';
import { api } from '../../services/api';
import { choices, FOOD, FURNISHING, media as mediaUrl, PREFERRED, SLEEP, SMOKING, TENANT } from '../../utils/labels';

const EMPTY = {
  title: '', category: 'shared', description: '', furnishing: 'semi', preferredGender: 'any', availableBeds: 1, currentRoommates: 1, state: 'Maharashtra', city: '', area: '', street: '', postalCode: '',
  lat: null, lng: null, showExactLocation: false, shareMobile: false, college: '', collegeDistanceKm: '', rent: '', deposit: '', maintenance: '', electricity: '', water: '', brokerage: '', otherCharges: '',
  foodPreference: 'any', smoking: 'any', sleepSchedule: 'any', tenantType: 'student', availableFrom: '', expiresAt: '', amenities: [],
};
const CHARGES = ['deposit', 'maintenance', 'electricity', 'water', 'brokerage', 'otherCharges'];
const toForm = (room) => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, k === 'amenities' ? room.amenities.map((a) => a.slug) : k === 'showExactLocation' ? room.exactLocation : CHARGES.includes(k) ? room[k] || '' : room[k] ?? EMPTY[k]]));

const Section = ({ title, children }) => <section className="panel"><h2 className="mb-5 text-xl">{title}</h2><div className="grid gap-5 sm:grid-cols-2">{children}</div></section>;
const Full = ({ children }) => <div className="sm:col-span-2">{children}</div>;

export default function PostRoom() {
  const { id } = useParams();
  const { user } = useApp();
  if (!user.emailVerified) return <div className="wrap max-w-xl py-10"><Empty icon={MailWarning} title="Verify your email first" action={<Button component={Link} to="/verify-email" state={{ from: id ? `/rooms/${id}/edit` : '/post' }} variant="contained">Enter the code</Button>}>This helps keep fake rooms off RoomVacancy24.</Empty></div>;
  return id ? <EditRoom id={id} /> : <RoomForm />;
}

function EditRoom({ id }) {
  const { data, error, reload } = useLoad(() => api.room(id), [id]);
  if (error) return <div className="wrap py-10"><Failed error={error} onRetry={reload} /></div>;
  if (!data) return <Loading />;
  if (!data.listing.mine) return <div className="wrap py-10"><Empty title="This is not your room" action={<Button component={Link} to={`/rooms/${id}`} variant="contained">View room</Button>}>Only the student who posted it can change it.</Empty></div>;
  return <RoomForm room={data.listing} />;
}

function RoomForm({ room }) {
  const { options, notify } = useApp();
  const navigate = useNavigate();
  const { control, send, watch, setValue, clearErrors, getValues, trigger, setError, failure, setFailure, busy } = useApiForm({ defaultValues: room ? toForm(room) : EMPTY });
  const [items, setItems] = useState(() => (room?.media ?? []).map((m) => ({ key: m.id, id: m.id, type: m.type, src: mediaUrl(m.name) })));
  const [mediaError, setMediaError] = useState('');
  const [savingDraft, setSavingDraft] = useState(false);
  const isDraft = !room || room.status === 'draft';
  const [lat, lng, city] = watch(['lat', 'lng', 'city']);
  const known = options.cities.find((c) => c.name.toLowerCase() === city?.trim().toLowerCase());

  const upload = async (values, intent) => {
    setMediaError('');
    const form = new FormData();
    let file = 0;
    const media = items.map((item) => (item.id ? { id: item.id } : { file: file++ }));
    form.append('intent', intent);
    form.append('data', JSON.stringify({ ...values, media }));
    for (const item of items) if (item.blob) form.append('media', item.blob, item.type === 'video' ? 'video.mp4' : 'photo.jpg');
    try {
      return (await api.saveRoom(room?.id, form)).listing;
    } catch (err) {
      if (err.field?.startsWith('media')) setMediaError(err.message);
      throw err;
    }
  };
  const publish = send(async (values) => {
    const saved = await upload(values, 'publish');
    notify(saved.status === 'pending' ? 'Sent for approval. We will tell you when it is live.' : isDraft ? 'Room published' : 'Changes saved');
    navigate(`/rooms/${saved.id}`, { replace: true });
  });
  const saveDraft = async () => {
    clearErrors();
    setFailure('');
    if (!await trigger('title', { shouldFocus: true })) return;
    setSavingDraft(true);
    try {
      const saved = await upload(getValues(), 'draft');
      notify('Draft saved');
      navigate(`/rooms/${saved.id}`);
    } catch (err) {
      if (err.field in EMPTY) setError(err.field, { message: err.message }, { shouldFocus: true });
      else setFailure(err.message);
    } finally {
      setSavingDraft(false);
    }
  };
  const pin = (a, b) => { setValue('lat', Number(a.toFixed(6))); setValue('lng', Number(b.toFixed(6))); };
  const locate = () => {
    if (!window.isSecureContext || !navigator.geolocation) return notify('Location needs a secure (https) connection. Tap the map instead.', 'warning');
    navigator.geolocation.getCurrentPosition(({ coords }) => pin(coords.latitude, coords.longitude), () => notify('Location is blocked or unavailable. Tap the map instead.', 'warning'), { enableHighAccuracy: true, timeout: 12000 });
  };
  const f = { control };
  const money = { ...f, type: 'number' };

  return (
    <div className="wrap max-w-4xl py-8"><h1 className="mb-6">{room ? 'Edit room' : 'Post your vacancy'}</h1>
      {(options.listingApproval || room?.status === 'rejected') && <Alert severity="info" sx={{ mb: 3 }}>{room?.reviewNote ? `Not approved: ${room.reviewNote}` : 'We check each room before students can see it.'}</Alert>}
      {room?.verified && <Alert severity="warning" sx={{ mb: 3 }}>Changing the address, room type or photos removes the Verified badge.</Alert>}
      <form noValidate onSubmit={publish} className="grid gap-6">
        <Section title="Basic details">
          <Full><Field {...f} name="title" label="Title" required rules={{ validate: (v) => v.trim().length >= 5 || 'Enter a title (at least 5 characters).' }} hint="For example: 1 bed free in 2 BHK near COEP" /></Full>
          <Field {...f} name="category" label="Room type" choices={options.categories.map((c) => ({ value: c.slug, label: c.name }))} />
          <Field {...f} name="furnishing" label="Furnishing" choices={choices(FURNISHING)} />
          <Field {...f} name="availableBeds" label="Beds free (roommates needed)" type="number" required />
          <Field {...f} name="currentRoommates" label="Students living there now" type="number" />
          <Full><Field {...f} name="description" label="Description" multiline minRows={4} hint="House rules, the building, who lives there." slotProps={{ htmlInput: { maxLength: 2000 } }} /></Full>
        </Section>
        <Section title="Location">
          <Suggest {...f} name="city" label="City" required options={options.cities.map((c) => c.name)} />
          <Field {...f} name="area" label="Area" required />
          <Field {...f} name="street" label="Building and street" />
          <Field {...f} name="postalCode" label="PIN code" slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 6 } }} />
          <Field {...f} name="state" label="State" />
          <Suggest {...f} name="college" label="Nearest college" options={options.colleges} />
          <Field {...f} name="collegeDistanceKm" label="Distance to college (km)" type="number" />
          <Full><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="text-muted">{lat != null ? 'Pin placed. Drag it or tap the map to move it.' : 'Tap the map to mark the room.'}</p><div className="flex gap-2">{lat != null && <Button size="small" onClick={() => { setValue('lat', null); setValue('lng', null); }}>Remove pin</Button>}<Button size="small" variant="outlined" startIcon={<LocateFixed size={18} />} onClick={locate}>Use my location</Button></div></div>
            <RoomMap point={lat != null ? [lat, lng] : null} centre={known ? [known.lat, known.lng] : null} onPick={pin} /></Full>
          <Full><Check {...f} name="showExactLocation" label="Show the exact address and pin to registered students" hint="If off, they see only the area and an approximate position." /></Full>
        </Section>
        <Section title="Rent and charges">
          <Field {...money} name="rent" label="Rent per person, per month (₹)" required /><Field {...money} name="deposit" label="Deposit per person (₹)" />
          <Field {...money} name="maintenance" label="Maintenance per month (₹)" /><Field {...money} name="electricity" label="Electricity per month (₹)" />
          <Field {...money} name="water" label="Water per month (₹)" /><Field {...money} name="brokerage" label="Brokerage, one time (₹)" /><Field {...money} name="otherCharges" label="Other charges (₹)" />
        </Section>
        <section className="panel"><h2 className="mb-4 text-xl">Facilities</h2>
          <Controller control={control} name="amenities" render={({ field }) => <div className="flex flex-wrap gap-2">{options.amenities.map((a) => { const on = field.value.includes(a.slug); return <Chip key={a.slug} label={a.name} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} aria-pressed={on} onClick={() => field.onChange(on ? field.value.filter((s) => s !== a.slug) : [...field.value, a.slug])} sx={{ height: 38 }} />; })}</div>} /></section>
        <Section title="Who you are looking for">
          <Field {...f} name="preferredGender" label="For" choices={choices(PREFERRED)} /><Field {...f} name="tenantType" label="Suits" choices={choices(TENANT)} />
          <Field {...f} name="foodPreference" label="Food" choices={choices(FOOD)} /><Field {...f} name="smoking" label="Smoking" choices={choices(SMOKING)} /><Field {...f} name="sleepSchedule" label="Sleep schedule" choices={choices(SLEEP)} />
        </Section>
        <Section title="Dates and contact">
          <Field {...f} name="availableFrom" label="Available from" type="date" hint="Leave empty if it is free now." /><Field {...f} name="expiresAt" label="Stop showing after" type="date" hint="Leave empty to keep it open." />
          <Full><Check {...f} name="shareMobile" label="Show my mobile number to registered students" hint="Turn this on so students can call or WhatsApp you. It is hidden once the room is filled." /></Full>
        </Section>
        <section className="panel"><h2 className="mb-4 text-xl">Photos and video</h2><MediaPicker items={items} setItems={setItems} error={mediaError} /></section>
        <FormError>{failure}</FormError>
        <div className="flex flex-col gap-3 sm:flex-row-reverse"><Button type="submit" variant="contained" size="large" loading={busy} disabled={savingDraft}>{isDraft ? 'Publish room' : 'Save changes'}</Button>{isDraft && <Button variant="outlined" size="large" onClick={saveDraft} loading={savingDraft} disabled={busy}>Save draft and preview</Button>}</div>
      </form>
    </div>
  );
}
