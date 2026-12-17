import { motion } from 'framer-motion';

// Three lines that turn into a cross while the menu is open.
const LINE = 'absolute left-0 h-0.5 w-full rounded-full bg-current';
const spring = { type: 'spring', stiffness: 500, damping: 32 };
export default function MenuButton({ open, onClick, className = '' }) {
  return (
    <button type="button" onClick={onClick} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} className={`grid size-11 cursor-pointer place-items-center rounded-full text-navy transition-colors hover:bg-sky ${className}`}>
      <span className="relative block h-4 w-5.5">
        <motion.span className={`${LINE} top-0`} animate={open ? { top: 7, rotate: 45 } : { top: 0, rotate: 0 }} transition={spring} />
        <motion.span className={`${LINE} top-[7px] origin-left`} animate={open ? { opacity: 0, scaleX: 0.2 } : { opacity: 1, scaleX: 0.7 }} transition={spring} />
        <motion.span className={`${LINE} top-[14px]`} animate={open ? { top: 7, rotate: -45 } : { top: 14, rotate: 0 }} transition={spring} />
      </span>
    </button>
  );
}
