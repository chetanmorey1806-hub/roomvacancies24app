import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Button } from '@mui/material';
import AuthCard from '../../components/AuthCard';
import { FormError } from '../../components/Feedback';
import { Password, passwordRules, Strength } from '../../components/Fields';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { api } from '../../services/api';

export default function ResetPassword() {
  const { notify, signOut } = useApp();
  const navigate = useNavigate();
  // The token comes after # so it is never sent to a server or written to its logs.
  const [token] = useState(() => window.location.hash.slice(1));
  useEffect(() => { window.history.replaceState(window.history.state, '', window.location.pathname); }, []);
  const { control, send, watch, failure, busy } = useApiForm({ defaultValues: { password: '' } });
  if (!/^[a-f0-9]{64}$/.test(token)) return <AuthCard title="Reset password" lead=""><Alert severity="error">This reset link is not complete. <Link to="/forgot-password" className="link">Ask for a new one</Link></Alert></AuthCard>;
  return (
    <AuthCard title="Choose a new password" lead="This logs you out on every device.">
      <form noValidate onSubmit={send(async ({ password }) => { await api.resetPassword({ token, password }); signOut(); notify('Password changed. Log in with the new one.'); navigate('/login', { replace: true }); })} className="grid gap-5">
        <Password control={control} name="password" label="New password" rules={passwordRules} autoComplete="new-password" hint="8 or more characters, with a letter and a number." />
        <Strength value={watch('password')} /><FormError>{failure}</FormError><Button type="submit" variant="contained" loading={busy}>Change password</Button>
      </form>
    </AuthCard>
  );
}
