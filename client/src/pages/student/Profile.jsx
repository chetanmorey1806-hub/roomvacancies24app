import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, Button, LinearProgress } from '@mui/material';
import { Camera } from 'lucide-react';
import Badges from '../../components/Badges';
import { FormError } from '../../components/Feedback';
import { Check, Field } from '../../components/Fields';
import { PersonalFields, StudyFields } from '../../components/StudentFields';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { api } from '../../services/api';
import { choices, FOOD, media, PREFERRED } from '../../utils/labels';
import { shrinkPhoto } from '../../utils/shrink';

const FIELDS = ['fullName', 'mobile', 'gender', 'dateOfBirth', 'college', 'course', 'branch', 'academicYear', 'city', 'preferredLocation', 'monthlyBudget', 'foodPreference', 'roomTypePreference', 'preferredRoommateGender', 'lifestyle', 'about'];

export default function Profile() {
  const { user, setUser, options, notify } = useApp();
  const [uploading, setUploading] = useState(false);
  const { control, send, failure, busy } = useApiForm({ defaultValues: { ...Object.fromEntries(FIELDS.map((k) => [k, user[k] ?? ''])), showProfile: user.showProfile } });
  const changePhoto = async (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const blob = await shrinkPhoto(file, 600).catch(() => { throw new Error('That photo could not be opened. Use a JPG or PNG.'); });
      setUser((await api.updatePhoto(blob)).user);
      notify('Photo updated');
    } catch (err) { notify(err.message, 'error'); } finally { setUploading(false); }
  };
  const f = { control };
  return (
    <div className="wrap max-w-4xl py-8">
      <div className="panel mb-6 overflow-hidden p-0! "><div className="band h-24 sm:h-32" /><div className="flex flex-col gap-4 p-5 pt-0 sm:flex-row sm:items-start sm:gap-5 sm:p-6 sm:pt-0">
        <div className="relative z-10 -mt-12 size-26 shrink-0 rounded-full border-4 border-card"><Avatar src={user.photo ? media(user.photo) : undefined} alt="Your photo" sx={{ width: 96, height: 96, bgcolor: 'primary.main', fontSize: 36, fontWeight: 700 }}>{user.fullName[0].toUpperCase()}</Avatar>
          <label className="absolute -right-1 -bottom-1 grid size-10 cursor-pointer place-items-center rounded-full border-2 border-white bg-navy text-white focus-within:outline-3 focus-within:outline-[#5aa0f2]"><Camera size={19} /><input type="file" accept="image/*" disabled={uploading} onChange={changePhoto} aria-label="Change profile photo" className="absolute inset-0 cursor-pointer opacity-0" /></label></div>
        <div className="min-w-0 flex-1 sm:pt-4"><h1 translate="no" className="text-2xl wrap-anywhere">{user.fullName}</h1><p className="text-muted wrap-anywhere">{user.email}</p>
          <div className="mt-2 grid gap-2"><Badges student={user} /><Link to="/verification" className="link justify-self-start">{user.emailVerified ? 'Get more badges' : 'Verify email'}</Link></div></div>
        <div className="sm:w-52 sm:pt-5"><p className="mb-1 text-sm font-semibold">Profile {user.completion}% complete</p><LinearProgress variant="determinate" value={user.completion} aria-label="Profile completion" sx={{ height: 8, borderRadius: 8 }} /></div>
      </div></div>
      <form noValidate onSubmit={send(async (values) => { setUser((await api.updateProfile(values)).user); notify('Profile saved'); })} className="grid gap-6">
        <section className="panel"><h2 className="mb-5 text-xl">About you</h2>{(user.idVerified || user.collegeEmailVerified) && <p className="mb-5 rounded-xl bg-sky p-3 text-sm">Changing your name or college removes the badges that were checked against them.</p>}<div className="grid gap-5 sm:grid-cols-2"><PersonalFields control={control} /><StudyFields control={control} /></div></section>
        <section className="panel"><h2 className="mb-5 text-xl">What you are looking for</h2><div className="grid gap-5 sm:grid-cols-2">
          <Field {...f} name="preferredLocation" label="Preferred area" /><Field {...f} name="monthlyBudget" label="Monthly budget (₹)" type="number" />
          <Field {...f} name="roomTypePreference" label="Room type" emptyLabel="Not selected" choices={options.categories.map((c) => ({ value: c.slug, label: c.name }))} />
          <Field {...f} name="preferredRoommateGender" label="Roommates" emptyLabel="Not selected" choices={choices(PREFERRED)} /><Field {...f} name="foodPreference" label="Food" emptyLabel="Not selected" choices={choices(FOOD)} />
          <Field {...f} name="lifestyle" label="Lifestyle" hint="For example: early riser, quiet, plays cricket" slotProps={{ htmlInput: { maxLength: 300 } }} />
          <div className="sm:col-span-2"><Field {...f} name="about" label="About me" multiline minRows={3} slotProps={{ htmlInput: { maxLength: 600 } }} /></div></div></section>
        <section className="panel"><h2 className="mb-2 text-xl">Privacy</h2><Check {...f} name="showProfile" label="Registered students can open my profile" hint="They never see your email, mobile number or date of birth there." /></section>
        <FormError>{failure}</FormError><Button type="submit" variant="contained" size="large" loading={busy} sx={{ justifySelf: { sm: 'end' } }}>Save profile</Button>
      </form>
    </div>
  );
}
