import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Avatar, Button } from '@mui/material';
import Badges from '../../components/Badges';
import ReportDialog from '../../components/ReportDialog';
import Reviews, { RatingLine } from '../../components/Reviews';
import { Confirm, Failed } from '../../components/Feedback';
import { useApp } from '../../context/AppContext';
import { useLoad } from '../../hooks/useLoad';
import { Loading } from '../../layouts/SiteLayout';
import { api } from '../../services/api';
import { FOOD, GENDER, media, place, shortDate } from '../../utils/labels';

export default function StudentView() {
  const { id } = useParams();
  const { user, notify } = useApp();
  const navigate = useNavigate();
  const [blocking, setBlocking] = useState(false);
  const [reporting, setReporting] = useState(false);
  const { data, error } = useLoad(() => api.student(id), [id]);
  if (error) return <div className="wrap py-10"><Failed error={error} /></div>;
  if (!data) return <Loading />;
  const s = data.student;
  const facts = [['College', s.college], ['Course', place(s.course, s.branch, s.academicYear)], ['City', s.city], ['Gender', GENDER[s.gender]], ['Food', FOOD[s.foodPreference]], ['Lifestyle', s.lifestyle], ['Joined', shortDate(s.joinedAt)]].filter(([, v]) => v);
  const block = async () => {
    try { await api.block(s.id); notify(`${s.fullName} is blocked`); navigate('/rooms', { replace: true }); } catch (err) { notify(err.message, 'error'); }
  };
  return (
    <div className="wrap max-w-2xl py-8"><div className="panel">
      <div className="flex items-center gap-4"><Avatar src={s.photo ? media(s.photo) : undefined} alt="" sx={{ width: 80, height: 80, bgcolor: 'primary.main', fontSize: 30, fontWeight: 700 }}>{s.fullName[0].toUpperCase()}</Avatar><div><h1 translate="no" className="text-2xl wrap-anywhere">{s.fullName}</h1><div className="mt-1.5 grid gap-1.5"><RatingLine rating={s.rating} /><Badges student={s} /></div></div></div>
      {s.about && <p translate="no" className="mt-5 whitespace-pre-wrap wrap-anywhere">{s.about}</p>}
      <dl className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">{facts.map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="font-semibold wrap-anywhere">{v}</dd></div>)}</dl>
      {s.id !== user.id && <div className="mt-4 -ml-2 flex flex-wrap gap-1"><Button color="error" onClick={() => setReporting(true)}>Report this student</Button><Button color="error" onClick={() => setBlocking(true)}>Block this student</Button></div>}
      <Confirm open={blocking} title={`Block ${s.fullName}?`} confirm="Block" danger onConfirm={block} onClose={() => setBlocking(false)}>You will not see each other’s profile, rooms or messages. Open requests between you are cancelled. They are not told.</Confirm>
      {reporting && <ReportDialog target={{ type: 'user', id: s.id }} onClose={() => setReporting(false)} />}
    </div><Reviews type="user" id={s.id} className="mt-6" /></div>
  );
}
