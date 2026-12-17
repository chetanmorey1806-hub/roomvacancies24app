import { Link } from 'react-router-dom';

export default function Logo({ light = false }) {
  return (
    <Link to="/" aria-label="RoomVacancy24, home" className={`group flex shrink-0 items-center gap-2 font-bold leading-none ${light ? 'text-white' : 'text-navy'}`}>
      <svg viewBox="0 0 100 88" className="h-11 w-12 transition-transform duration-500 ease-[cubic-bezier(.2,.9,.3,1.4)] group-hover:-translate-y-0.5 group-hover:-rotate-6" aria-hidden="true">
        <path d="M6 46 50 10l17 14V13h10v19l17 14M20 47v28M80 47v12" fill="none" stroke="currentColor" strokeWidth="8" strokeLinejoin="round" strokeLinecap="round" />
        <path d="M41 38h8v8h-8zM52 38h8v8h-8zM41 49h8v8h-8zM52 49h8v8h-8z" fill="currentColor" />
        <path d="M2 82c36 6 70-4 96-30-18 32-58 50-96 30z" fill={light ? '#5aa0f2' : 'var(--logo-smile, #075bc8)'} />
      </svg>
      <span translate="no" className="text-lg leading-none">Room<br />Vacancy<span className="ml-0.5 rounded-md bg-primary px-1 text-white">24</span></span>
    </Link>
  );
}
