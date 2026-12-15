import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Button } from '@mui/material';
import AuthCard from '../../components/AuthCard';
import { FormError } from '../../components/Feedback';
import { Field } from '../../components/Fields';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { api } from '../../services/api';

export default function VerifyEmail() {
  const { user, setUser, notify } = useApp();
  const next = useLocation().state?.from ?? '/rooms';
  const [wait, setWait] = useState(60);
  const { control, send, failure, setFailure, busy } = useApiForm({ defaultValues: { code: '' } });
  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  if (user.emailVerified) return <Navigate to={next} replace />;

  const resend = async () => {
    setFailure('');
    try { await api.sendOtp(); setWait(60); notify('New code sent'); } catch (err) { setFailure(err.message); }
  };
  return (
    <AuthCard title="Verify your email" lead={<>Enter the 6-digit code sent to <strong className="wrap-anywhere">{user.email}</strong>.</>} footer={<Link to={next} className="link">Do this later</Link>}>
      <form noValidate onSubmit={send(async ({ code }) => { const data = await api.verifyEmail(code); setUser(data.user); notify('Email verified'); })} className="grid gap-5">
        <Field control={control} name="code" label="Verification code" required autoComplete="one-time-code" slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 6, className: 'text-center text-2xl font-bold tracking-[.4em]' } }} />
        <FormError>{failure}</FormError>
        <Button type="submit" variant="contained" loading={busy}>Verify email</Button>
        <Button onClick={resend} disabled={wait > 0}>{wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}</Button>
      </form>
    </AuthCard>
  );
}
