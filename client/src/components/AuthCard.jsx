import { Heart, PhoneCall, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import welcomePhoto from '../assets/photos/welcome.webp';

const POINTS = [[PhoneCall, 'Talk to the roommate. No agent in between.'], [Heart, 'Registration is free for students.'], [ShieldCheck, 'Your number and exact address stay hidden until you share them.']];

// On wide screens a picture panel stands beside the form; on phones only the form is shown.
export default function AuthCard({ title, lead, children, footer, wide = false }) {
  return (
    <div className="wrap grid items-start gap-12 py-8 sm:py-12 lg:grid-cols-[1fr_1.15fr]">
      <motion.aside initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6, ease: [0.2, 0.7, 0.2, 1] }} className="band sticky top-24 hidden overflow-hidden rounded-3xl p-9 lg:block">
        <span aria-hidden="true" className="glow -top-16 -right-16 size-64 bg-[#3b8cff] opacity-40" />
        <div className="overflow-hidden rounded-2xl"><img src={welcomePhoto} alt="" width="1100" height="900" className="ken aspect-4/3 w-full object-cover" /></div>
        <p className="mt-7 text-4xl leading-tight font-extrabold"><span>Find Your</span> <em className="text-[#8fc0fb]">Perfect Room</em></p>
        <ul className="mt-5 grid gap-3.5">{POINTS.map(([Icon, text], i) => <motion.li key={text} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.35 + i * 0.12 }} className="flex items-start gap-3 text-[#d3e2f9]"><Icon size={21} className="mt-0.5 shrink-0 text-[#8fc0fb]" />{text}</motion.li>)}</ul>
      </motion.aside>
      <div className={`mx-auto w-full ${wide ? 'max-w-2xl' : 'max-w-md lg:pt-8'}`}>
        <h1>{title}</h1><p className="mt-1.5 mb-6 text-muted">{lead}</p>
        <motion.div initial={{ opacity: 0, y: 20, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.5, delay: 0.1, ease: [0.2, 0.7, 0.2, 1] }} className="panel">{children}</motion.div>{footer && <p className="mt-5 text-center">{footer}</p>}
      </div>
    </div>
  );
}
