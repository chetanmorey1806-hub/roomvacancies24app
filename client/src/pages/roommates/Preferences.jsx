import { useNavigate } from 'react-router-dom';
import { Button } from '@mui/material';
import { Failed, FormError } from '../../components/Feedback';
import { Check, Field, Suggest } from '../../components/Fields';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { useLoad } from '../../hooks/useLoad';
import { Loading } from '../../layouts/SiteLayout';
import { api } from '../../services/api';
import { choices, FOOD, PREFERRED } from '../../utils/labels';

const KEYS = ['city', 'area', 'monthlyBudget', 'roomType', 'food', 'smoking', 'sleepSchedule', 'cleanliness', 'studySchedule', 'hobbies', 'moveInDate'];

export default function Preferences() {
  const { user } = useApp();
  const { data, error, reload } = useLoad(api.preferences);
  if (error) return <div className="wrap py-10"><Failed error={error} onRetry={reload} /></div>;
  if (!data) return <Loading />;
  // First time: start from what the profile already says.
  const start = data.preferences ?? { city: user.city, area: user.preferredLocation, monthlyBudget: user.monthlyBudget, roomType: user.roomTypePreference, food: user.foodPreference, genderPreference: user.preferredRoommateGender ?? 'any', isActive: true };
  return <PreferencesForm start={start} />;
}

function PreferencesForm({ start }) {
  const { options, notify } = useApp();
  const navigate = useNavigate();
  const { control, send, failure, busy } = useApiForm({ defaultValues: { ...Object.fromEntries(KEYS.map((k) => [k, start[k] ?? ''])), genderPreference: start.genderPreference, isActive: start.isActive } });
  const f = { control };
  const open = { ...f, emptyLabel: 'Not answered' };
  return (
    <div className="wrap max-w-3xl py-8"><h1>Roommate preferences</h1><p className="mt-1 mb-6 text-muted">Only the city is required. Each extra answer makes the match more useful.</p>
      <form noValidate onSubmit={send(async (values) => { await api.savePreferences(values); notify('Preferences saved'); navigate('/roommates'); })} className="grid gap-6">
        <section className="panel grid gap-5 sm:grid-cols-2"><h2 className="text-xl sm:col-span-2">Where and when</h2>
          <Suggest {...f} name="city" label="City" required options={options.cities.map((c) => c.name)} /><Field {...f} name="area" label="Area" />
          <Field {...f} name="monthlyBudget" label="Monthly budget (₹)" type="number" /><Field {...open} name="roomType" label="Room type" choices={options.categories.map((c) => ({ value: c.slug, label: c.name }))} />
          <Field {...f} name="moveInDate" label="Moving in from" type="date" /><Field {...f} name="genderPreference" label="Roommates" choices={choices(PREFERRED)} /></section>
        <section className="panel grid gap-5 sm:grid-cols-2"><h2 className="text-xl sm:col-span-2">Daily life</h2>
          <Field {...open} name="food" label="Food" choices={choices(FOOD)} /><Field {...open} name="smoking" label="Smoking" choices={[{ value: 'no', label: 'I do not smoke' }, { value: 'yes', label: 'I smoke' }]} />
          <Field {...open} name="sleepSchedule" label="Sleep" choices={[{ value: 'early', label: 'Early to bed' }, { value: 'late', label: 'Up late' }]} /><Field {...open} name="studySchedule" label="Study time" choices={[{ value: 'morning', label: 'Morning' }, { value: 'night', label: 'Night' }, { value: 'flexible', label: 'Any time' }]} />
          <Field {...open} name="cleanliness" label="Cleanliness" choices={['Relaxed', 'Fairly relaxed', 'Average', 'Tidy', 'Very tidy'].map((label, i) => ({ value: i + 1, label }))} /><Field {...f} name="hobbies" label="Hobbies" hint="Separate with commas: cricket, chess" slotProps={{ htmlInput: { maxLength: 300 } }} /></section>
        <section className="panel"><Check {...f} name="isActive" label="Show me to students looking for roommates" hint="Turn this off when you have found someone. Your answers are kept." /></section>
        <FormError>{failure}</FormError><Button type="submit" variant="contained" size="large" loading={busy}>Save and see matches</Button>
      </form></div>
  );
}
