import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Pagination } from '@mui/material';
import { Check, Minus, SlidersHorizontal, UserPlus, Users } from 'lucide-react';
import ChatButton from '../../components/ChatButton';
import { CardSkeletons, Empty, Failed, FormError } from '../../components/Feedback';
import { Field } from '../../components/Fields';
import PageBand from '../../components/PageBand';
import Person from '../../components/Person';
import { useApp } from '../../context/AppContext';
import { useApiForm } from '../../hooks/useApiForm';
import { useLoad } from '../../hooks/useLoad';
import { api } from '../../services/api';
import { isFuture, place, rupees, shortDate } from '../../utils/labels';

function AskDialog({ person, onClose, onSent }) {
  const { control, send, failure, busy } = useApiForm({ defaultValues: { message: '' } });
  return (
    <Dialog open onClose={busy ? undefined : onClose}><form noValidate onSubmit={send(async ({ message }) => { await api.sendRoommateRequest({ userId: person.id, message }); onSent(); })}>
      <DialogTitle sx={{ fontWeight: 700 }}>Ask {person.name} to be your roommate</DialogTitle>
      <DialogContent><div className="grid gap-4 pt-1"><Field control={control} name="message" label="Message (optional)" multiline minRows={3} autoFocus slotProps={{ htmlInput: { maxLength: 500 } }} /><p className="text-sm text-muted">You can chat once they accept.</p><FormError>{failure}</FormError></div></DialogContent>
      <DialogActions sx={{ p: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" variant="contained" loading={busy}>Send request</Button></DialogActions>
    </form></Dialog>
  );
}

function StudentCard({ person, onAsk }) {
  const { match, request } = person;
  return (
    <article className="flex min-w-0 flex-col gap-4 rounded-2xl border border-line/60 bg-card p-5 shadow-card transition duration-200 hover:shadow-lift">
      <div className="flex items-center gap-3"><Person name={person.name} photo={person.photo} size={56} />
        <div className="min-w-0 flex-1"><h3 className="wrap-anywhere"><Link to={`/students/${person.id}`} translate="no" className="hover:underline">{person.name}</Link></h3><p className="text-sm text-muted wrap-anywhere">{place(person.course, person.college)}</p></div>
        {match.score !== null && <p className="grid size-18 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(var(--color-primary) ${match.score}%, var(--color-sky) 0)` }}><span className="grid size-15 place-content-center rounded-full bg-card text-center leading-none"><span className="font-extrabold text-primary">{match.score}%</span><span className="mt-0.5 text-xs text-muted">match</span></span></p>}</div>
      <p>{place(person.area, person.city)}{person.monthlyBudget && <>, up to <strong>{rupees(person.monthlyBudget)}</strong></>}{person.roomType && `, ${person.roomType}`}{isFuture(person.moveInDate) && `, from ${shortDate(person.moveInDate)}`}</p>
      <ul className="grid gap-1.5">{match.matches.map((m) => <li key={m} className="flex items-center gap-2"><Check size={18} className="shrink-0 text-success" aria-label="Match" />{m}</li>)}{match.differences.map((m) => <li key={m} className="flex items-center gap-2 text-muted"><Minus size={18} className="shrink-0" aria-label="Difference" />{m}</li>)}</ul>
      {match.commonInterests.length > 0 && <p>Both like <strong>{match.commonInterests.join(', ')}</strong></p>}
      <p className="text-sm text-muted">{match.score === null ? `Only ${match.compared} answers in common, too few for a percentage.` : `Based on ${match.compared} of ${match.outOf} answers you both gave.`}</p>
      <div className="mt-auto">{!request ? <Button fullWidth variant="contained" startIcon={<UserPlus size={19} />} onClick={() => onAsk(person)}>Send request</Button>
        : request.status === 'accepted' ? <ChatButton target={{ userId: person.id }} fullWidth variant="contained" />
        : <Button fullWidth variant="outlined" component={Link} to="/requests?tab=roommates">{request.sentByMe ? 'Request sent' : 'Answer their request'}</Button>}</div>
    </article>
  );
}

export default function FindRoommates() {
  const { user, notify } = useApp();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [asking, setAsking] = useState(null);
  const { data, loading, error, reload } = useLoad(() => api.recommendations(page), [page]);
  const ask = (person) => {
    if (user.emailVerified) return setAsking(person);
    notify('Verify your email before sending a request.', 'warning');
    navigate('/verify-email', { state: { from: '/roommates' } });
  };
  const ready = data && !data.needsPreferences;
  return (
    <>
      <PageBand title="Find roommates" lead="Students looking in your city, best match first." action={ready && <Button component={Link} to="/roommates/preferences" variant="contained" startIcon={<SlidersHorizontal size={18} />}>My preferences</Button>} />
      <div className="wrap py-7">
        {error ? <Failed error={error} onRetry={reload} /> : loading && !data ? <CardSkeletons count={3} />
          : data.needsPreferences ? <Empty icon={Users} title="What kind of roommate suits you?" action={<Button component={Link} to="/roommates/preferences" variant="contained">Add my preferences</Button>}>Answer a few questions about budget, food and sleep. We compare them with other students in your city.</Empty>
          : data.items.length ? <><div className="cards">{data.items.map((p) => <StudentCard key={p.id} person={p} onAsk={ask} />)}</div>
            {data.pages > 1 && <Pagination className="mt-8 flex justify-center" count={data.pages} page={page} color="primary" onChange={(e, p) => { setPage(p); window.scrollTo(0, 0); }} />}</>
          : <Empty icon={Users} title="No one in your city yet" action={<Button component={Link} to="/roommates/preferences" variant="contained">Change my preferences</Button>}>New students appear here when they add their preferences.</Empty>}
      </div>
      {asking && <AskDialog person={asking} onClose={() => setAsking(null)} onSent={() => { setAsking(null); notify('Request sent'); reload(); }} />}
    </>
  );
}
