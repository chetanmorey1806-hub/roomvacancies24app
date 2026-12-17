import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Chip } from '@mui/material';
import { BadgeCheck, House, IdCard, Mail, School, Smartphone } from 'lucide-react';
import DocumentDialog from '../../components/DocumentDialog';
import { Failed, FormError } from '../../components/Feedback';
import { Field } from '../../components/Fields';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { useLoad } from '../../hooks/useLoad';
import { api } from '../../services/api';
import { phoneAvailable, sendPhoneCode } from '../../services/phone';
import { shortDate } from '../../utils/labels';

const Row = ({ icon: Icon, title, done, children }) => (
  <section className="panel flex gap-4"><span className="grid size-11 shrink-0 place-items-center rounded-full bg-sky text-primary"><Icon size={22} /></span><div className="min-w-0 flex-1"><h2 className="mb-1 flex flex-wrap items-center gap-2 text-lg">{title}{done && <Chip size="small" color="success" icon={<BadgeCheck size={15} />} label="Done" />}</h2>{children}</div></section>
);

function CollegeEmail() {
  const { setUser, notify } = useApp();
  const [sentTo, setSentTo] = useState('');
  const ask = useApiForm({ defaultValues: { email: '' } });
  const confirm = useApiForm({ defaultValues: { code: '' } });
  if (!sentTo) return (
    <form noValidate onSubmit={ask.send(async ({ email }) => { await api.sendCollegeCode(email); setSentTo(email); })} className="mt-3 grid gap-3">
      <Field control={ask.control} name="email" label="College email" type="email" required hint="For example: name@college.ac.in" /><FormError>{ask.failure}</FormError><Button type="submit" variant="contained" loading={ask.busy} sx={{ justifySelf: 'start' }}>Send code</Button></form>
  );
  return (
    <form noValidate onSubmit={confirm.send(async ({ code }) => { setUser((await api.verifyCollegeEmail(code)).user); notify('College email verified'); })} className="mt-3 grid gap-3">
      <p>Enter the 6-digit code sent to <strong className="wrap-anywhere" translate="no">{sentTo}</strong>.</p>
      <Field control={confirm.control} name="code" label="Verification code" required autoComplete="one-time-code" slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 6 } }} /><FormError>{confirm.failure}</FormError>
      <div className="flex flex-wrap gap-2"><Button type="submit" variant="contained" loading={confirm.busy}>Verify</Button><Button onClick={() => setSentTo('')}>Change email or resend</Button></div></form>
  );
}

function MobileCheck({ mobile }) {
  const { setUser, notify } = useApp();
  const [check, setCheck] = useState(null);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  const confirm = useApiForm({ defaultValues: { code: '' } });
  const send = async () => {
    setProblem('');
    setSending(true);
    try { const checker = await sendPhoneCode(mobile); setCheck(() => checker); notify('Code sent by SMS'); } catch (err) { setProblem(err.message); } finally { setSending(false); }
  };
  if (!check) return (
    <div className="mt-3 grid gap-3"><FormError>{problem}</FormError><Button variant="contained" onClick={send} loading={sending} sx={{ justifySelf: 'start' }}>Send code by SMS</Button></div>
  );
  return (
    <form noValidate onSubmit={confirm.send(async ({ code }) => { setUser((await api.verifyMobile(await check(code))).user); notify('Mobile number verified'); })} className="mt-3 grid gap-3">
      <p>Enter the 6-digit code sent to <strong translate="no">+91 {mobile}</strong>.</p>
      <Field control={confirm.control} name="code" label="SMS code" required autoComplete="one-time-code" slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 6 } }} /><FormError>{confirm.failure}</FormError>
      <div className="flex flex-wrap gap-2"><Button type="submit" variant="contained" loading={confirm.busy}>Verify</Button><Button onClick={() => setCheck(null)}>Send again</Button></div></form>
  );
}

const RESULT = { pending: ['Being checked', 'warning'], approved: ['Verified', 'success'], rejected: ['Not verified', 'error'] };
export default function Verification() {
  const { user } = useApp();
  const { data, error, reload } = useLoad(api.verification);
  const [adding, setAdding] = useState(false);
  const waiting = data?.items.some((i) => i.kind === 'student_id' && i.status === 'pending');
  return (
    <div className="wrap max-w-2xl py-8"><h1 className="mb-2">Verification</h1><p className="mb-6 text-muted">Badges help other students trust you. All of these are optional except your email.</p>
      <div className="grid gap-5">
        <Row icon={Mail} title="Email" done={user.emailVerified}>{user.emailVerified ? <p className="text-muted wrap-anywhere" translate="no">{user.email}</p> : <Link to="/verify-email" state={{ from: '/verification' }} className="link">Verify email</Link>}</Row>
        {phoneAvailable && data?.mobileReady && <Row icon={Smartphone} title="Mobile number" done={user.mobileVerified}>{user.mobileVerified ? <p className="text-muted" translate="no">+91 {user.mobile}</p>
          : user.mobile ? <><p className="text-muted">We send a code by SMS to <span translate="no">+91 {user.mobile}</span>.</p><MobileCheck mobile={user.mobile} /></>
          : <p className="text-muted">Add your mobile number in <Link to="/profile" className="link">My profile</Link> first.</p>}</Row>}
        <Row icon={School} title="College email" done={user.collegeEmailVerified}>{user.collegeEmailVerified ? <p className="text-muted wrap-anywhere" translate="no">{user.collegeEmail}</p> : <><p className="text-muted">We send a code to the address your college gave you.</p><CollegeEmail /></>}</Row>
        <Row icon={IdCard} title="Student ID card" done={user.idVerified}>{user.idVerified ? <p className="text-muted">If you change your name or college, this has to be checked again.</p> : <><p className="mb-3 text-muted">Our team compares the card with your profile.</p>{waiting ? <Chip color="warning" label="Being checked" /> : <Button variant="contained" onClick={() => setAdding(true)} disabled={!user.emailVerified}>Add ID card photo</Button>}</>}</Row>
        <Row icon={House} title="Your rooms"><p className="text-muted">Open <Link to="/my-rooms" className="link">My rooms</Link> and choose Verify on a room.</p></Row>
      </div>
      {error ? <div className="mt-6"><Failed error={error} onRetry={reload} /></div> : data?.items.length > 0 && <section className="panel mt-6"><h2 className="mb-2 text-xl">Your requests</h2><ul className="divide-y divide-line">{data.items.map((i) => <li key={i.id} className="flex items-start justify-between gap-3 py-3"><div className="min-w-0"><p className="font-semibold wrap-anywhere">{i.kind === 'listing' ? i.title : 'Student ID card'}</p>{i.note && <p className="wrap-anywhere" translate="no">{i.note}</p>}<p className="text-sm text-muted">{shortDate(i.createdAt)}</p></div><Chip size="small" label={RESULT[i.status][0]} color={RESULT[i.status][1]} /></li>)}</ul></section>}
      {adding && <DocumentDialog kind="student_id" onClose={() => setAdding(false)} onSent={() => { setAdding(false); reload(); }} />}
    </div>
  );
}
