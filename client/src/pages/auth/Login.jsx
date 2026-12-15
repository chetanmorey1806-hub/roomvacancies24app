import { Link, useLocation } from 'react-router-dom';
import { Button } from '@mui/material';
import AuthCard from '../../components/AuthCard';
import { FormError } from '../../components/Feedback';
import { Field, Password } from '../../components/Fields';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { api } from '../../services/api';

export default function Login() {
  const { signIn, notify } = useApp();
  const { state } = useLocation();
  const { control, send, failure, busy } = useApiForm({ defaultValues: { identifier: '', password: '' } });
  const submit = send(async (values) => {
    const data = await api.login(values);
    signIn(data); // the route guard then opens the page the student wanted
    if (data.reactivated) notify('Welcome back. Your account is active again.');
  });
  return (
    <AuthCard title="Login" lead="See room details, locations and contact numbers." footer={<>New here? <Link to="/register" state={state} className="link">Register</Link></>}>
      <form noValidate onSubmit={submit} className="grid gap-5">
        <Field control={control} name="identifier" label="Email or mobile number" required autoComplete="username" />
        <Password control={control} name="password" label="Password" required />
        <Link to="/forgot-password" className="link -mt-2 justify-self-end text-sm">Forgot password?</Link>
        <FormError>{failure}</FormError><Button type="submit" variant="contained" loading={busy}>Login</Button>
      </form>
    </AuthCard>
  );
}
