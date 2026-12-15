import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button } from '@mui/material';
import AuthCard from '../../components/AuthCard';
import { FormError } from '../../components/Feedback';
import { Field } from '../../components/Fields';
import { useApiForm } from '../../hooks/useApiForm';
import { api } from '../../services/api';

export default function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const { control, send, failure, busy } = useApiForm({ defaultValues: { email: '' } });
  return (
    <AuthCard title="Forgot password" lead="We will email you a link to choose a new one." footer={<Link to="/login" className="link">Back to login</Link>}>
      <form noValidate onSubmit={send(async ({ email }) => { await api.forgotPassword(email); setSent(true); })} className="grid gap-5">
        <Field control={control} name="email" label="Email" type="email" required autoComplete="email" />
        <FormError>{failure}</FormError>
        {sent && <Alert severity="info">If this email has an account, a reset link is on its way. It works for 30 minutes.</Alert>}
        <Button type="submit" variant="contained" loading={busy}>Send reset link</Button>
      </form>
    </AuthCard>
  );
}
