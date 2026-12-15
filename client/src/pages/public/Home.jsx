import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Accordion, AccordionDetails, AccordionSummary, Button } from '@mui/material';
import { motion } from 'framer-motion';
import { ArrowRight, ChevronDown, Handshake, House, MapPin, Megaphone, PhoneCall, Search, ShieldCheck, UserPlus, Users } from 'lucide-react';
import heroPhoto from '../../assets/photos/hero.webp';
import studentsPhoto from '../../assets/photos/students.webp';
import { CardSkeletons, Empty, Failed } from '../../components/Feedback';
import RoomCard from '../../components/RoomCard';
import { useApp } from '../../context/AppContext';
import { useLoad } from '../../hooks/useLoad';
import { api } from '../../services/api';

const STEPS = [[UserPlus, 'Register', 'Create your student account and verify your email.'], [Search, 'Search or post', 'Find a room near your college, or list the free bed in yours.'], [Handshake, 'Visit and decide', 'Call, see the room, meet the roommates, then move in.']];
const WHY = [[Users, 'From students', 'Rooms are posted by the students who live in them.'], [PhoneCall, 'Direct contact', 'Talk to the roommate. No agent in between.'], [ShieldCheck, 'You control privacy', 'Your number and exact address stay hidden until you share them.']];

const PHOTOS = Object.fromEntries(Object.entries(import.meta.glob('../../assets/photos/*.webp', { eager: true, query: '?url', import: 'default' })).map(([file, url]) => [file.match(/([^/]+)\.webp$/)[1], url]));

export default function Home() {
  const { user, options } = useApp();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useLoad(api.home);
  const [q, setQ] = useState('');
  const search = (e) => { e.preventDefault(); navigate(`/rooms${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`); };

  return (
    <>
      <section className="hero relative isolate overflow-hidden bg-linear-160 from-white from-10% via-[#e4f0ff] to-[#bfdbfd] pt-9 pb-24 lg:pt-16 lg:pb-36">
        <div className="hero-sky absolute inset-x-0 bottom-10 -z-10 h-52 opacity-50" />
        <div className="wrap grid items-center gap-10 md:grid-cols-2 lg:gap-16">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
            <h1 className="text-[clamp(2.6rem,1.2rem+4.2vw,4.75rem)] leading-[1.02]">Find Your<br /><em className="text-primary">Perfect Room</em></h1>
            <p className="mt-4 max-w-md text-lg font-medium">Rooms, PGs and flats with a free bed, posted by students like you.</p>
            <form onSubmit={search} role="search" className="mt-6 flex max-w-lg items-center gap-2 rounded-2xl bg-card p-2 pl-4 shadow-card focus-within:outline-3 focus-within:outline-[#5aa0f2]">
              <MapPin className="shrink-0 text-primary" size={22} aria-hidden="true" />
              <input value={q} onChange={(e) => setQ(e.target.value)} type="search" aria-label="Search by city, area or college" placeholder="City, area or college" className="min-w-0 flex-1 py-2 outline-none placeholder:text-muted" />
              <Button type="submit" variant="contained" aria-label="Search rooms" sx={{ minWidth: 50, px: 1.5 }}><Search size={21} /></Button>
            </form>
            <Button component={Link} to="/post" variant="contained" color="secondary" size="large" startIcon={<Megaphone size={20} />} sx={{ mt: 2.5 }}>Post Your Vacancy</Button>
          </motion.div>
          <motion.img initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5 }} src={heroPhoto} alt="" width="1280" height="960" fetchPriority="high" className="h-52 w-full rounded-3xl border-6 border-card object-cover object-[50%_75%] shadow-2xl shadow-navy/25 sm:h-72 md:h-auto md:border-8" />
        </div>
        <svg viewBox="0 0 1200 110" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-x-0 -bottom-px -z-10 h-24 w-full">
          <path d="M0 70C220 10 420 100 700 62S1080 0 1200 30v80H0z" fill="#8fc0fb" /><path d="M0 88C260 40 480 108 760 78s320-50 440-34v66H0z" fill="#075bc8" /><path d="M0 104c300-34 560 4 800-14s300-24 400-16v36H0z" fill="var(--color-page)" />
        </svg>
      </section>

      <div className="wrap grid gap-16 pt-8 lg:gap-24">
        <section><h2 className="mb-5">Popular categories</h2>
          <div className="grid grid-cols-2 gap-3 min-[480px]:grid-cols-4 sm:gap-4 xl:grid-cols-8">
            {options.categories.map(({ slug, name }) => (
              <Link key={slug} to={`/rooms?category=${slug}`} className="group relative isolate flex aspect-4/3 items-end overflow-hidden rounded-2xl bg-navy shadow-card transition duration-200 hover:-translate-y-1 hover:shadow-lift xl:aspect-3/4"><img src={PHOTOS[slug] ?? PHOTOS.single} alt="" width="640" height="440" loading="lazy" className="absolute inset-0 -z-10 size-full object-cover transition-transform duration-500 group-hover:scale-110" /><span className="w-full bg-linear-to-t from-[#041a47] via-[#041a47]/70 to-transparent px-3.5 pt-12 pb-3 text-lg leading-tight font-bold text-white">{name}</span></Link>
            ))}
          </div></section>

        <section><div className="mb-5 flex items-baseline justify-between"><h2>Latest vacancies</h2>{data?.latest.length > 0 && <Link to="/rooms" className="link">View all</Link>}</div>
          {loading ? <CardSkeletons count={3} /> : error ? <Failed error={error} onRetry={reload} /> : data.latest.length
            ? <div className="rail">{data.latest.map((room) => <RoomCard key={room.id} room={room} />)}</div>
            : <Empty icon={House} title="No rooms posted yet" action={<Button component={Link} to="/post" variant="contained">Post a room</Button>}>Have a free bed? Be the first to post it.</Empty>}</section>

        {data?.cities.length > 0 && <section><h2 className="mb-5">Cities with open rooms</h2><ul className="flex flex-wrap gap-3">{data.cities.map((c) => <li key={c.name}><Link to={`/rooms?q=${encodeURIComponent(c.name)}`} className="block rounded-xl border border-line bg-card px-5 py-3 font-semibold text-navy hover:border-primary">{c.name} <span className="font-medium text-muted">{c.rooms} {c.rooms === 1 ? 'room' : 'rooms'}</span></Link></li>)}</ul></section>}

        <section><h2 className="mb-6">How it works</h2>
          <ol className="grid gap-4 md:grid-cols-3 lg:gap-6">{STEPS.map(([Icon, title, text]) => <li key={title} className="panel flex gap-4 md:flex-col"><span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary text-white"><Icon size={26} /></span><div><h3>{title}</h3><p className="text-muted">{text}</p></div></li>)}</ol></section>

        <section className="band grid overflow-hidden rounded-3xl lg:grid-cols-2"><img src={studentsPhoto} alt="" width="1200" height="900" loading="lazy" className="h-56 w-full object-cover sm:h-80 lg:h-full" />
          <div className="px-6 py-8 sm:px-10 lg:py-14"><h2 className="mb-6 text-white">Why RoomVacancy24</h2>
            <ul className="grid gap-6">{WHY.map(([Icon, title, text]) => <li key={title} className="flex gap-4"><span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/12 text-[#8fc0fb]"><Icon size={24} /></span><div><h3 className="text-white">{title}</h3><p className="text-[#d3e2f9]">{text}</p></div></li>)}</ul></div></section>

        <section className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
          <div><h2>Stay safe</h2><p className="mt-2 mb-4 text-muted">Never send a deposit before you have visited the room and met the people living there.</p><Link to="/safety" className="link inline-flex items-center gap-1">Read the safety tips <ArrowRight size={17} /></Link></div>
          {data?.faq.length > 0 && <div><h2 className="mb-3">Common questions</h2>{data.faq.map((f) => <Accordion key={f.id} disableGutters elevation={0} sx={{ bgcolor: 'transparent', borderBottom: '1px solid var(--color-line)', '&::before': { display: 'none' } }}><AccordionSummary expandIcon={<ChevronDown size={20} />} sx={{ px: 0, fontWeight: 600 }}>{f.question}</AccordionSummary><AccordionDetails sx={{ px: 0, pt: 0, color: 'text.secondary' }}>{f.answer}</AccordionDetails></Accordion>)}</div>}
        </section>

        {user === null && <section className="flex flex-col items-start justify-between gap-5 rounded-3xl bg-sky p-7 sm:flex-row sm:items-center"><div><h2>Ready to find your room?</h2><p className="text-muted">Registration is free for students.</p></div><Button component={Link} to="/register" variant="contained" size="large">Register</Button></section>}
      </div>
    </>
  );
}
