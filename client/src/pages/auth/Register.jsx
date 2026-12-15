import { Link, useLocation } from 'react-router-dom';
import { Button } from '@mui/material';
import AuthCard from '../../components/AuthCard';
import { FormError } from '../../components/Feedback';
import { Check, Field, Password, passwordRules, Strength } from '../../components/Fields';
import { PersonalFields, StudyFields } from '../../components/StudentFields';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { api } from '../../services/api';

const empty = { fullName: '', email: '', mobile: '', password: '', confirm: '', gender: '', dateOfBirth: '', college: '', course: '', branch: '', academicYear: '', city: '', acceptTerms: false };

export default function Register() {
  const { signIn } = useApp();
  const { state } = useLocation();
  const { control, send, watch, failure, busy } = useApiForm({ defaultValues: empty });
  const submit = send(async ({ confirm, ...values }) => {
    signIn(await api.register(values)); // the route guard then opens the verification page
  });
  return (
    <AuthCard wide title="Register" lead="One account to find a room or post your own." footer={<>Already registered? <Link to="/login" state={state} className="link">Login</Link></>}>
      <form noValidate onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
        <PersonalFields control={control} />
        <h2 className="text-lg sm:col-span-2">Your studies</h2>
        <StudyFields control={control} />
        <h2 className="text-lg sm:col-span-2">Login details</h2>
        <div className="sm:col-span-2"><Field control={control} name="email" label="Email" type="email" required autoComplete="email" hint="We send a verification code here." /></div>
        <Password control={control} name="password" label="Password" rules={passwordRules} autoComplete="new-password" hint="8 or more characters, with a letter and a number." />
        <Password control={control} name="confirm" label="Confirm password" autoComplete="new-password" rules={{ validate: (v, all) => v === all.password || 'Passwords do not match.' }} />
        <div className="sm:col-span-2"><Strength value={watch('password')} /></div>
        <div className="sm:col-span-2"><Check control={control} name="acceptTerms" rules={{ validate: (v) => v || 'Accept the terms to register.' }} label={<>I accept the <Link to="/terms" target="_blank" className="link">terms and privacy policy</Link></>} /></div>
        <div className="grid gap-4 sm:col-span-2"><FormError>{failure}</FormError><Button type="submit" variant="contained" size="large" loading={busy}>Register</Button></div>
      </form>
    </AuthCard>
  );
}
