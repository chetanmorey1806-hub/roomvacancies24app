import { useState } from 'react';
import { Button } from '@mui/material';
import { MailCheck } from 'lucide-react';
import { Empty, FormError } from '../../components/Feedback';
import { Field } from '../../components/Fields';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { api } from '../../services/api';

export default function Contact() {
  const { user, options } = useApp();
  const [sent, setSent] = useState(false);
  const { control, send, failure, busy } = useApiForm({ defaultValues: { name: user?.fullName ?? '', email: user?.email ?? '', message: '' } });
  return (
    <div className="wrap max-w-xl py-9"><h1 className="mb-5">Contact us</h1>
      {(options.supportEmail || options.supportPhone) && <p className="mb-5 flex flex-wrap gap-x-6 gap-y-1">{options.supportEmail && <a href={`mailto:${options.supportEmail}`} className="link">{options.supportEmail}</a>}{options.supportPhone && <a href={`tel:${options.supportPhone.replace(/[^+\d]/g, '')}`} className="link">{options.supportPhone}</a>}</p>}
      {sent ? <Empty icon={MailCheck} title="Message received" action={<Button onClick={() => setSent(false)}>Send another</Button>}>We will reply to your email address.</Empty> : (
        <form noValidate onSubmit={send(async (v) => { await api.contact(v); setSent(true); })} className="panel grid gap-5">
          <Field control={control} name="name" label="Name" required autoComplete="name" />
          <Field control={control} name="email" label="Email" type="email" required autoComplete="email" />
          <Field control={control} name="message" label="Message" required multiline minRows={4} />
          <FormError>{failure}</FormError><Button type="submit" variant="contained" loading={busy}>Send message</Button>
        </form>)}
    </div>
  );
}
