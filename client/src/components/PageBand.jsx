import { motion } from 'framer-motion';

// The dark heading strip used by the search pages.
export default function PageBand({ title, lead, action, children }) {
  return (
    <section className="band overflow-hidden"><span aria-hidden="true" className="glow -top-24 right-10 size-72 bg-[#3b8cff] opacity-35" /><span aria-hidden="true" className="glow -bottom-32 left-1/4 size-64 bg-[#7a5cff] opacity-25 [animation-delay:-6s]" /><motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="wrap relative py-8 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-white">{title}</h1>{lead && <p className="mt-1.5 text-[#d3e2f9]">{lead}</p>}</div>{action}</div>{children}
    </motion.div></section>
  );
}
