import { lazy, Suspense, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Alert, Avatar, Button, Chip, Skeleton } from '@mui/material';
import { ArrowLeft, CalendarCheck, Check, Flag, MapPin, MessagesSquare, Phone, QrCode, Share2, ShieldAlert } from 'lucide-react';
import { Failed } from '../../components/Feedback';
import { Cover, FavoriteButton } from '../../components/RoomCard';
import BrandIcon from '../../components/BrandIcon';
import Reveal from '../../components/Reveal';
import Badges from '../../components/Badges';
import ReportDialog from '../../components/ReportDialog';
import Reviews, { RatingLine } from '../../components/Reviews';
import ChatButton from '../../components/ChatButton';
import RequestDialog from '../../components/RequestDialog';
import RoomMap from '../../components/RoomMap';
import { useApp } from '../../context/AppContext';
import { useLoad } from '../../hooks/useLoad';
import { api } from '../../services/api';
import { FOOD, FURNISHING, isFuture, media, place, PREFERRED, rupees, shortDate, SLEEP, SMOKING, STATUS, TENANT } from '../../utils/labels';

const QrDialog = lazy(() => import('../../components/QrDialog'));
export const Facts = ({ items }) => <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">{items.filter(Boolean).map(([label, value]) => <div key={label}><dt className="text-sm text-muted">{label}</dt><dd className="font-semibold wrap-anywhere">{value}</dd></div>)}</dl>;

// The photos stand side by side: swipe on a phone, or use the small pictures.
export function Gallery({ room }) {
  const [index, setIndex] = useState(0);
  const strip = useRef(null);
  const show = (i) => strip.current.scrollTo({ left: i * strip.current.clientWidth, behavior: 'smooth' });
  const many = room.media.length > 1;
  return (
    <div>
      <div className="relative overflow-hidden rounded-2xl bg-sky sm:rounded-3xl">
        <div ref={strip} onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]">
          {room.media.length ? room.media.map((m, i) => <div key={m.id} className="aspect-4/3 w-full shrink-0 snap-center sm:aspect-16/10">{m.type === 'video' ? <video src={media(m.name)} controls preload="metadata" className="size-full bg-black" /> : <Cover name={m.name} alt={`${room.title}, photo ${i + 1}`} />}</div>)
            : <div className="aspect-16/10 w-full lg:aspect-2/1"><Cover type={room.category} /></div>}
        </div>
        {many && <span className="absolute right-3 bottom-3 rounded-lg bg-black/60 px-2.5 py-1 text-sm font-semibold text-white">{index + 1} / {room.media.length}</span>}
      </div>
      {many && <div className="mt-3 hidden gap-2 overflow-x-auto p-1 sm:flex">{room.media.map((m, i) => (
        <button key={m.id} type="button" onClick={() => show(i)} aria-label={`Show ${m.type === 'video' ? 'video' : `photo ${i + 1}`}`} aria-pressed={i === index} className={`h-16 w-22 shrink-0 cursor-pointer overflow-hidden rounded-xl border-3 ${i === index ? 'border-primary' : 'border-transparent'}`}>
          {m.type === 'video' ? <span className="grid size-full place-items-center bg-navy text-sm font-semibold text-white">Video</span> : <img src={media(m.name)} alt="" className="size-full object-cover" />}</button>))}</div>}
    </div>
  );
}

export default function RoomDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { notify } = useApp();
  const [asking, setAsking] = useState(false);
  const [qr, setQr] = useState(false);
  const [reporting, setReporting] = useState(false);
  const { data, loading, error, reload } = useLoad(() => api.room(id), [id]);
  if (error) return <div className="wrap py-8"><Failed error={error} onRetry={error.status === 404 ? undefined : reload} /></div>;
  if (loading && !data) return <div className="wrap grid gap-4 py-8"><Skeleton variant="rounded" height={320} /><Skeleton height={50} width="60%" /><Skeleton height={30} width="40%" /></div>;

  const room = data.listing;
  const location = place(room.street, room.area, room.city, room.postalCode);
  const mapTarget = room.exactLocation && room.lat != null ? `${room.lat},${room.lng}` : location;
  const message = `Hi, I saw your room "${room.title}" in ${room.area} on RoomVacancy24. Is it still available?`;
  const share = async () => {
    const url = `${window.location.origin}/rooms/${room.id}`;
    try {
      if (navigator.share) await navigator.share({ title: room.title, url });
      else { await navigator.clipboard.writeText(url); notify('Link copied'); }
    } catch (err) { if (err.name !== 'AbortError') notify(`Copy this link: ${url}`, 'info'); }
  };
  const charges = [['Maintenance', room.maintenance], ['Electricity', room.electricity], ['Water', room.water], ['Brokerage', room.brokerage], ['Other charges', room.otherCharges]].filter(([, v]) => v > 0);

  return (
    <>
    <div className="wrap py-5 sm:py-6">
      <Button onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/rooms'))} startIcon={<ArrowLeft size={19} />} sx={{ mb: 1.5, px: 1 }}>Back</Button>
      {room.mine && room.status !== 'active' && <Alert severity="info" sx={{ mb: 2 }}>{room.status === 'draft' ? 'This is a preview of your draft. Other students cannot see it.' : room.status === 'pending' ? 'We are checking this room. Students can see it after it is approved.' : room.status === 'rejected' ? `This room was not approved. ${room.reviewNote ?? ''} Edit it to send it again.` : `This room is ${STATUS[room.status].label.toLowerCase()}. It is not in search results.`}</Alert>}
      <div className="grid gap-7 lg:grid-cols-[1fr_360px] xl:gap-10">
        <div className="contents lg:grid lg:min-w-0 lg:content-start lg:gap-7">
          <div className="order-1 min-w-0"><Gallery room={room} />
            <div className="mt-5 flex items-start justify-between gap-4"><h1 translate="no" className="wrap-anywhere">{room.title}</h1>{!room.mine && <FavoriteButton room={room} />}</div>
            <p className="mt-2 flex items-center gap-1 text-muted"><MapPin size={18} className="shrink-0 text-primary" />{place(room.area, room.city, room.state) || 'Location not added'}</p>{room.rating.count > 0 && <p className="mt-2"><RatingLine rating={room.rating} /></p>}
            <div className="mt-3 flex flex-wrap gap-2"><Chip label={room.categoryName} color="primary" /><Chip label={PREFERRED[room.preferredGender]} /><Chip label={FURNISHING[room.furnishing]} />{room.verified && <Chip label="Verified" color="success" />}{room.status !== 'active' && <Chip label={STATUS[room.status].label} color={STATUS[room.status].color} />}</div></div>
          <Reveal className="panel order-3"><h2 className="mb-4 text-xl">Room details</h2><Facts items={[['Beds free', room.availableBeds], ['Living there now', room.currentRoommates || 'No one'], ['Available from', isFuture(room.availableFrom) ? shortDate(room.availableFrom) : 'Now'], ['Suits', TENANT[room.tenantType]], ['Food', FOOD[room.foodPreference]], ['Smoking', SMOKING[room.smoking]], ['Sleep', SLEEP[room.sleepSchedule]], room.college && ['Near college', room.college], room.collegeDistanceKm != null && ['Distance to college', `${room.collegeDistanceKm} km`]]} /></Reveal>
          {room.amenities.length > 0 && <Reveal className="panel order-3"><h2 className="mb-4 text-xl">Facilities</h2><ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">{room.amenities.map((a) => <li key={a.slug} className="flex items-center gap-2 font-medium"><Check size={19} className="shrink-0 text-success" aria-hidden="true" />{a.name}</li>)}</ul></Reveal>}
          {room.description && <Reveal className="panel order-3"><h2 className="mb-3 text-xl">About this room</h2><p translate="no" className="max-w-prose whitespace-pre-wrap wrap-anywhere">{room.description}</p></Reveal>}
          <section className="panel order-3"><h2 className="mb-3 text-xl">Location</h2><p className="mb-3">{location || 'Not added yet'}</p>
            {!room.exactLocation && <p className="mb-3 text-sm text-muted">{room.mine ? 'Other students see only the area and an approximate map position.' : 'The student has chosen to show only the approximate area. Ask for the address before visiting.'}</p>}
            {room.lat != null && <RoomMap key={room.id} point={[room.lat, room.lng]} approximate={!room.exactLocation && !room.mine} />}
            {location && <Button variant="outlined" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapTarget)}`} target="_blank" rel="noopener" startIcon={<BrandIcon name="maps" />} sx={{ mt: 2 }}>Open in Google Maps</Button>}</section>
          {room.status !== 'draft' && <Reviews type="listing" id={room.id} className="order-3" />}
        </div>
        <motion.aside initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, delay: 0.1, ease: [0.2, 0.7, 0.2, 1] }} className="order-2 lg:sticky lg:top-24 lg:self-start"><div className="panel grid gap-4">
          <div><p className="text-3xl font-bold text-primary">{room.rent ? rupees(room.rent) : 'Not added'}</p><p className="text-sm text-muted">per person / month</p></div>
          <dl className="grid gap-1.5 border-y border-line py-3">{[['Deposit', room.deposit], ...charges].map(([label, value]) => <div key={label} className="flex justify-between"><dt className="text-muted">{label}</dt><dd className="font-semibold">{value ? rupees(value) : 'None'}</dd></div>)}</dl>
          <div className="flex items-center gap-3"><Avatar src={room.owner.photo ? media(room.owner.photo) : undefined} alt="" sx={{ bgcolor: 'primary.main', fontWeight: 700 }}>{room.owner.name[0].toUpperCase()}</Avatar><div className="min-w-0"><p translate="no" className="font-semibold wrap-anywhere">{room.owner.id ? <Link to={room.mine ? '/profile' : `/students/${room.owner.id}`} translate="no" className="hover:underline">{room.owner.name}</Link> : room.owner.name}</p><p className="text-sm text-muted">{room.mine ? 'Posted by you' : !room.owner.emailVerified && 'Email not verified'}</p>{!room.mine && <Badges student={room.owner} />}</div></div>
          {room.mine ? <Button component={Link} to={`/rooms/${room.id}/edit`} variant="contained">{room.status === 'draft' ? 'Finish and publish' : 'Edit room'}</Button>
            : room.mobile ? <><Button variant="contained" href={`tel:+91${room.mobile}`} startIcon={<Phone size={19} />}>Call {room.mobile}</Button><Button variant="outlined" href={`https://wa.me/91${room.mobile}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener" startIcon={<BrandIcon name="whatsapp" />} sx={{ borderColor: '#25D366', color: (t) => (t.palette.mode === 'dark' ? '#4ADE80' : '#128C4A'), '&:hover': { borderColor: '#25D366', bgcolor: 'rgb(37 211 102 / .08)' } }}>WhatsApp</Button></>
            : <p className="rounded-xl bg-sky p-3 text-sm">{room.status === 'active' ? 'This student has not shared a phone number. Use chat instead.' : 'This room is not open now, so the phone number is hidden.'}</p>}
          {!room.mine && room.status === 'active' && <>
            <ChatButton target={{ listingId: room.id }} variant="outlined" icon={MessagesSquare}>Chat on RoomVacancy24</ChatButton>
            {room.request ? <Button component={Link} to="/requests" variant="outlined" color="success" startIcon={<CalendarCheck size={19} />}>{{ pending: 'Request sent', accepted: 'Request accepted', visit_scheduled: 'Visit confirmed' }[room.request.status]}</Button>
              : <Button variant="outlined" onClick={() => setAsking(true)} startIcon={<CalendarCheck size={19} />}>Ask to visit</Button>}
          </>}
          <div className="-mx-2 flex flex-wrap justify-center"><Button size="small" onClick={share} startIcon={<Share2 size={18} />}>Share room</Button>
            {room.status !== 'draft' && <Button size="small" onClick={() => setQr(true)} startIcon={<QrCode size={18} />}>QR code</Button>}</div>
          {!room.mine && <p className="flex gap-2 text-sm text-muted"><ShieldAlert size={18} className="shrink-0 text-warning" /><span>Visit the room before paying. <Link to="/safety" className="link">Safety tips</Link></span></p>}
          {!room.mine && <Button size="small" color="error" onClick={() => setReporting(true)} startIcon={<Flag size={18} />}>Report room</Button>}
          <p className="text-sm text-muted">Room ID {room.id}{room.publishedAt && <>, posted {shortDate(room.publishedAt)}</>}</p>
        </div></motion.aside>
      </div>
      {qr && <Suspense fallback={null}><QrDialog room={room} url={`${window.location.origin}/rooms/${room.id}`} onClose={() => setQr(false)} /></Suspense>}
      {reporting && <ReportDialog target={{ type: 'listing', id: room.id }} onClose={() => setReporting(false)} />}
      {asking && <RequestDialog room={room} onClose={() => setAsking(false)} onSent={() => { setAsking(false); reload(); }} />}
    </div>
    <motion.div initial={{ y: 80 }} animate={{ y: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 30, delay: 0.2 }} className="sticky bottom-0 z-30 mt-6 flex items-center gap-3 border-t border-line bg-card/95 px-4 pt-2.5 pb-[max(.625rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
      <p className="mr-auto leading-tight"><strong className="block text-xl text-primary">{room.rent ? rupees(room.rent) : 'Not added'}</strong><span className="text-xs text-muted">per person / month</span></p>
      {room.mine ? <Button component={Link} to={`/rooms/${room.id}/edit`} variant="contained">{room.status === 'draft' ? 'Finish and publish' : 'Edit room'}</Button>
        : room.status === 'active' && <><ChatButton target={{ listingId: room.id }} variant={room.mobile ? 'outlined' : 'contained'} />{room.mobile && <Button variant="contained" href={`tel:+91${room.mobile}`} startIcon={<Phone size={18} />}>Call</Button>}</>}
    </motion.div></>
  );
}
