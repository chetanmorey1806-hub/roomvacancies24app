import { motion } from 'framer-motion';

// Fades a block up into place the first time it scrolls into view.
export default function Reveal({ as = 'section', delay = 0, className, children }) {
  const Tag = motion[as];
  return (
    <Tag initial={{ opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '0px 0px -80px 0px' }} transition={{ duration: 0.6, delay, ease: [0.2, 0.7, 0.2, 1] }} className={className}>
      {children}
    </Tag>
  );
}
