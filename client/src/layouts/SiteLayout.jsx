import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Alert, Avatar, Badge, Button, CircularProgress, Divider, Drawer, IconButton, Menu, MenuItem } from '@mui/material';
import { BadgeCheck, Bell, CalendarCheck, CirclePlus, Heart, House, Info, ListChecks, LogIn, LogOut, Mail, MessageCircle, MessagesSquare, Plus, Search, Settings, ShieldCheck, Star, User, Users, Wallet, Warehouse } from 'lucide-react';
import MenuButton from '../components/MenuButton';
import LookMenu from '../components/LookMenu';
import OfflineBar from '../components/OfflineBar';
import Logo from '../components/Logo';
import { useApp } from '../context/AppContext';
import { useLive } from '../context/LiveContext';
import { api } from '../services/api';
import { media } from '../utils/labels';

const MAIN = [['/', 'Home', House], ['/rooms', 'Find Rooms', Search], ['/roommates', 'Find Roommates', Users], ['/post', 'Post Vacancy', CirclePlus], ['/about', 'About Us', Info], ['/contact', 'Contact', Mail]];
const MINE = [['/my-rooms', 'My rooms', Warehouse], ['/requests', 'Requests', CalendarCheck], ['/saved', 'Saved rooms', Heart], ['/expenses', 'Money', Wallet], ['/moving', 'Moving in', ListChecks], ['/community', 'Community', MessagesSquare], ['/profile', 'My profile', User], ['/verification', 'Verification', BadgeCheck], ['/reviews', 'My reviews', Star], ['/settings', 'Account settings', Settings]];
const FOOTER = [[['/rooms', 'Find Rooms'], ['/roommates', 'Find Roommates'], ['/post', 'Post Vacancy'], ['/community', 'Community']], [['/safety', 'Safety'], ['/about', 'About Us'], ['/contact', 'Contact'], ['/terms', 'Terms and privacy']]];

export default function SiteLayout() {
  const { user, signOut, notify } = useApp();
  const { counts } = useLive();
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const main = useRef(null);
  const first = useRef(true);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname]);

  const logout = async () => {
    setAnchor(null);
    setDrawer(false);
    try { await api.logout(); signOut(); } catch (err) { notify(err.message, 'error'); }
  };
  const staff = Boolean(user) && user.role !== 'student';
  const panel = ['/admin', 'Admin panel', ShieldCheck];
  const top = staff ? MAIN.filter(([to]) => ['/', '/about', '/contact'].includes(to)) : MAIN;
  const own = staff ? [panel] : MINE;
  const links = staff ? [...top, panel] : user ? [...MAIN, ['/chat', 'Chat', MessageCircle], ...MINE] : MAIN;
  const talking = /^\/chat\/./.test(pathname); // a conversation uses the full height
  const viewing = /^\/rooms\/[^/]+$/.test(pathname) && Boolean(user) && !staff; // a room page has its own bar at the bottom
  const beside = Boolean(user) && !staff && [...MINE.map(([to]) => to), '/notifications', '/recent', '/chat', '/my-rooms'].some((to) => pathname === to || (to === '/community' && pathname.startsWith('/community/')));
  const tabs = staff ? [MAIN[0], ['/about', 'About', Info], panel] : [MAIN[0], ['/rooms', 'Find', Search], ['/post', 'Post', CirclePlus], ['/chat', 'Chat', MessageCircle], user ? ['/profile', 'Profile', User] : ['/login', 'Log in', LogIn]];

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="absolute -left-full z-50 bg-card p-3 focus:left-2 focus:top-2">Skip to content</a>
      <header className={`print:hidden sticky top-0 z-30 border-b border-line/70 bg-card/85 backdrop-blur-xl transition-shadow duration-300 ${scrolled ? 'header-shadow' : ''}`}>
        <div className="wrap flex h-17 items-center gap-2 sm:gap-4">
          <Logo />
          <nav aria-label="Main" className="ml-auto hidden gap-1 xl:flex">
            {top.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `relative isolate rounded-xl px-2.5 py-2 font-semibold whitespace-nowrap transition-colors hover:text-primary ${isActive ? 'text-primary' : 'text-navy'}`}>{({ isActive }) => <>
              {isActive && <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-xl bg-sky" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
              {label}{isActive && <motion.span layoutId="nav-line" className="absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full bg-primary" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}</>}</NavLink>)}
          </nav>
          <div className="ml-auto flex items-center gap-1 sm:gap-2 xl:ml-1">
            <LookMenu />
            {user ? (
              <>{!staff && <>
                <IconButton component={Link} to="/chat" aria-label={`Chat, ${counts.chats} unread`} sx={{ display: { xs: 'none', lg: 'inline-flex' }, color: 'secondary.main' }}><Badge badgeContent={counts.chats} color="primary"><MessageCircle /></Badge></IconButton>
                <IconButton component={Link} to="/notifications" aria-label={`Notifications, ${counts.notifications} unread`} sx={{ color: 'secondary.main' }}><Badge badgeContent={counts.notifications} color="primary"><motion.span key={counts.notifications} className="grid" animate={counts.notifications ? { rotate: [0, -16, 14, -10, 6, 0] } : {}} transition={{ duration: 0.7 }}><Bell /></motion.span></Badge></IconButton></>}
                <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label="Account menu" aria-haspopup="menu" sx={{ display: { xs: 'none', lg: 'inline-flex' } }}>
                  <Avatar src={user.photo ? media(user.photo) : undefined} alt="" sx={{ bgcolor: 'primary.main', fontWeight: 700, outline: '2px solid transparent', outlineOffset: 2, transition: 'outline-color .25s', '.MuiIconButton-root:hover &': { outlineColor: 'var(--color-primary)' } }}>{user.fullName[0].toUpperCase()}</Avatar>
                </IconButton>
                <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { minWidth: 240 } } }}>
                  <div className="px-3 pt-2 pb-3"><p translate="no" className="font-bold text-navy">{user.fullName}</p><p className="text-sm text-muted">{user.email}</p></div><Divider sx={{ mb: 0.5 }} />
                  {own.map(([to, label, Icon]) => <MenuItem key={to} component={Link} to={to} onClick={() => setAnchor(null)} sx={{ gap: 1.5 }}><Icon size={19} className="text-primary" />{label}</MenuItem>)}
                  <Divider /><MenuItem onClick={logout} sx={{ gap: 1.5, color: 'error.main' }}><LogOut size={19} />Log out</MenuItem>
                </Menu>
              </>
            ) : user === null && (
              <>
                <Button component={Link} to="/login" sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>Login</Button>
                <Button component={Link} to="/register" variant="contained" size="small" sx={{ '@media (max-width: 430px)': { display: 'none' } }}>Register</Button>
              </>
            )}
            <MenuButton open={drawer} onClick={() => setDrawer(true)} className="xl:hidden" />
          </div>
        </div>
      </header>

      <Drawer anchor="right" open={drawer} onClose={() => setDrawer(false)} slotProps={{ paper: { sx: { width: 'min(88vw, 340px)', borderRadius: '24px 0 0 24px' } } }}>
        <nav aria-label="Menu" className="flex min-h-full flex-col">
          <div className="band flex items-center justify-between px-4 py-3.5"><Logo light /><MenuButton open onClick={() => setDrawer(false)} className="text-white hover:bg-white/10" /></div>
          {user && <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="mx-3 mt-3 flex items-center gap-3 rounded-2xl bg-sky p-3">
            <Avatar src={user.photo ? media(user.photo) : undefined} alt="" sx={{ bgcolor: 'primary.main', fontWeight: 700, width: 46, height: 46 }}>{user.fullName[0].toUpperCase()}</Avatar>
            <div className="min-w-0"><p translate="no" className="truncate font-bold text-navy">{user.fullName}</p><p className="truncate text-sm text-muted">{user.email}</p></div></motion.div>}
          <motion.ul initial="hide" animate="show" variants={{ show: { transition: { staggerChildren: 0.03, delayChildren: 0.1 } } }} className="grid gap-0.5 p-3">
            {links.map(([to, label, Icon]) => <motion.li key={to} variants={{ hide: { opacity: 0, x: 24 }, show: { opacity: 1, x: 0 } }}>
              <NavLink to={to} end={to === '/'} onClick={() => setDrawer(false)} className={({ isActive }) => `group flex items-center gap-3.5 rounded-xl px-3 py-2.5 font-semibold transition-colors ${isActive ? 'bg-primary text-white' : 'text-navy hover:bg-sky'}`}>
                <Icon size={20} className="shrink-0 transition-transform duration-300 group-hover:scale-115 group-hover:-rotate-6" />{label}</NavLink></motion.li>)}
          </motion.ul>
          <div className="mt-auto grid gap-2 border-t border-line p-3">
            {user ? <Button onClick={logout} variant="outlined" color="error" startIcon={<LogOut size={19} />}>Log out</Button>
              : <div className="grid grid-cols-2 gap-2"><Button component={Link} to="/login" variant="outlined" onClick={() => setDrawer(false)}>Login</Button><Button component={Link} to="/register" variant="contained" onClick={() => setDrawer(false)}>Register</Button></div>}
          </div>
        </nav>
      </Drawer>

      <OfflineBar />
      {user && !staff && !user.emailVerified && !talking && pathname !== '/verify-email' && (
        <Alert severity="warning" sx={{ borderRadius: 0, justifyContent: 'center' }}>Verify your email to post a room. <Link to="/verify-email" className="link">Enter the code</Link></Alert>
      )}
      <div className={beside ? 'beside mx-auto flex w-full max-w-7xl flex-1 lg:gap-10 lg:px-8 print:block' : 'flex flex-1 flex-col'}>
        {beside && <nav aria-label="My area" className="sticky top-25 my-8 hidden w-60 shrink-0 self-start rounded-2xl border border-line/60 bg-card p-2.5 shadow-card lg:block print:hidden">
          {MINE.map(([to, label, Icon]) => <NavLink key={to} to={to} className={({ isActive }) => `group relative isolate flex items-center gap-3 rounded-xl px-3 py-2.5 font-semibold transition-colors ${isActive ? 'text-white!' : 'text-navy hover:bg-sky'}`}>{({ isActive }) => <>{isActive && <motion.span layoutId="side-pill" className="absolute inset-0 -z-10 rounded-xl bg-primary shadow-card" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}<Icon size={20} className="shrink-0 transition-transform duration-300 group-hover:scale-115" />{label}</>}</NavLink>)}
        </nav>}
        <main id="main" ref={main} tabIndex={-1} className="min-w-0 flex-1 outline-none"><Suspense fallback={<Loading />}><motion.div key={pathname} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.2, 0.7, 0.2, 1] }} className={talking ? 'h-full' : undefined}><Outlet /></motion.div></Suspense></main>
      </div>

      {!talking && <footer className={`band print:hidden ${viewing ? '' : 'mt-14'}`}>
        <div className="wrap grid gap-9 py-10 sm:grid-cols-[1.4fr_1fr_1fr] lg:py-14">
          <div><Logo light /><p className="mt-4 text-lg font-semibold italic">Find • Rent • Stay</p></div>
          {FOOTER.map((list) => <nav key={list[0][0]} aria-label="Footer"><ul className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-1">{list.map(([to, label]) => <li key={to}><Link to={to} className="font-medium text-[#d3e2f9] underline-offset-4 hover:text-white hover:underline">{label}</Link></li>)}</ul></nav>)}
        </div>
      </footer>}

      {!talking && !viewing && <nav aria-label="Quick links" className="print:hidden sticky bottom-0 z-30 grid auto-cols-fr grid-flow-col border-t border-line/70 bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px_rgb(8_43_112/.2)] backdrop-blur-md lg:hidden">
        {tabs.map(([to, label, Icon]) => <NavLink key={label} to={to} end={to === '/'} className={({ isActive }) => `flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-xs font-semibold ${isActive ? 'text-primary' : 'text-muted'}`}>{({ isActive }) => <>
          {to === '/post' ? <span className="-mt-6 grid size-13 place-items-center rounded-full border-4 border-card bg-linear-135 from-[#2f86ff] to-primary text-white shadow-lift transition-transform active:scale-90"><Plus size={25} /></span>
            : <span className="relative isolate grid h-7 w-14 place-items-center rounded-full">{isActive && <motion.span layoutId="tab-pill" className="absolute inset-0 -z-10 rounded-full bg-sky" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}<Badge badgeContent={to === '/chat' ? counts.chats : 0} color="primary"><motion.span className="grid" animate={isActive ? { y: [0, -4, 0], scale: [1, 1.15, 1] } : {}} transition={{ duration: 0.4 }}><Icon size={22} strokeWidth={isActive ? 2.4 : 2} /></motion.span></Badge></span>}{label}</>}</NavLink>)}
      </nav>}
    </div>
  );
}
export const Loading = () => <div className="grid min-h-60 place-items-center"><CircularProgress aria-label="Loading" /></div>;
