import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Alert, Avatar, Badge, Button, CircularProgress, Divider, Drawer, IconButton, List, ListItemButton, ListItemIcon, ListItemText, Menu, MenuItem } from '@mui/material';
import { BadgeCheck, Bell, CalendarCheck, CirclePlus, Heart, House, Info, ListChecks, LogIn, LogOut, Mail, Menu as MenuIcon, MessageCircle, MessagesSquare, Plus, Search, Settings, ShieldCheck, Star, User, UserPlus, Users, Wallet, Warehouse, X } from 'lucide-react';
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
      <header className="print:hidden sticky top-0 z-30 border-b border-line/70 bg-card/90 backdrop-blur-md">
        <div className="wrap flex h-17 items-center gap-2 sm:gap-4">
          <Logo />
          <nav aria-label="Main" className="ml-auto hidden gap-1 xl:flex">
            {top.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `rounded-xl px-2.5 py-2 font-semibold whitespace-nowrap transition-colors hover:bg-sky ${isActive ? 'bg-sky text-primary' : 'text-navy'}`}>{label}</NavLink>)}
          </nav>
          <div className="ml-auto flex items-center gap-1 sm:gap-2 xl:ml-1">
            <LookMenu />
            {user ? (
              <>{!staff && <>
                <IconButton component={Link} to="/chat" aria-label={`Chat, ${counts.chats} unread`} sx={{ display: { xs: 'none', lg: 'inline-flex' }, color: 'secondary.main' }}><Badge badgeContent={counts.chats} color="primary"><MessageCircle /></Badge></IconButton>
                <IconButton component={Link} to="/notifications" aria-label={`Notifications, ${counts.notifications} unread`} sx={{ color: 'secondary.main' }}><Badge badgeContent={counts.notifications} color="primary"><Bell /></Badge></IconButton></>}
                <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label="Account menu" aria-haspopup="menu" sx={{ display: { xs: 'none', lg: 'inline-flex' } }}>
                  <Avatar src={user.photo ? media(user.photo) : undefined} alt="" sx={{ bgcolor: 'primary.main', fontWeight: 700 }}>{user.fullName[0].toUpperCase()}</Avatar>
                </IconButton>
                <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
                  {own.map(([to, label]) => <MenuItem key={to} component={Link} to={to} onClick={() => setAnchor(null)}>{label}</MenuItem>)}
                  <Divider /><MenuItem onClick={logout}>Log out</MenuItem>
                </Menu>
              </>
            ) : user === null && (
              <>
                <Button component={Link} to="/login" sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>Login</Button>
                <Button component={Link} to="/register" variant="contained" size="small" sx={{ '@media (max-width: 430px)': { display: 'none' } }}>Register</Button>
              </>
            )}
            <IconButton onClick={() => setDrawer(true)} aria-label="Open menu" sx={{ display: { xl: 'none' }, color: 'secondary.main' }}><MenuIcon /></IconButton>
          </div>
        </div>
      </header>

      <Drawer anchor="right" open={drawer} onClose={() => setDrawer(false)}>
        <nav aria-label="Menu" className="w-72">
          <div className="flex items-center justify-between p-3 pl-4"><Logo /><IconButton onClick={() => setDrawer(false)} aria-label="Close menu"><X /></IconButton></div><Divider />
          <List>
            {links.map(([to, label, Icon]) => <ListItemButton key={to} component={NavLink} to={to} end={to === '/'} selected={pathname === to} onClick={() => setDrawer(false)}><ListItemIcon><Icon size={21} /></ListItemIcon><ListItemText primary={label} /></ListItemButton>)}
            {user ? <ListItemButton onClick={logout}><ListItemIcon><LogOut size={21} /></ListItemIcon><ListItemText primary="Log out" /></ListItemButton>
              : [['/login', 'Login', LogIn], ['/register', 'Register', UserPlus]].map(([to, label, Icon]) => <ListItemButton key={to} component={Link} to={to} onClick={() => setDrawer(false)}><ListItemIcon><Icon size={21} /></ListItemIcon><ListItemText primary={label} /></ListItemButton>)}
          </List>
        </nav>
      </Drawer>

      <OfflineBar />
      {user && !staff && !user.emailVerified && !talking && pathname !== '/verify-email' && (
        <Alert severity="warning" sx={{ borderRadius: 0, justifyContent: 'center' }}>Verify your email to post a room. <Link to="/verify-email" className="link">Enter the code</Link></Alert>
      )}
      <div className={beside ? 'beside mx-auto flex w-full max-w-7xl flex-1 lg:gap-10 lg:px-8 print:block' : 'flex flex-1 flex-col'}>
        {beside && <nav aria-label="My area" className="sticky top-25 my-8 hidden w-60 shrink-0 self-start rounded-2xl border border-line/60 bg-card p-2.5 shadow-card lg:block print:hidden">
          {MINE.map(([to, label, Icon]) => <NavLink key={to} to={to} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 font-semibold transition-colors ${isActive ? 'bg-primary text-white!' : 'text-navy hover:bg-sky'}`}><Icon size={20} className="shrink-0" />{label}</NavLink>)}
        </nav>}
        <main id="main" ref={main} tabIndex={-1} className="min-w-0 flex-1 outline-none"><Suspense fallback={<Loading />}><Outlet /></Suspense></main>
      </div>

      {!talking && <footer className={`band print:hidden ${viewing ? '' : 'mt-14'}`}>
        <div className="wrap grid gap-9 py-10 sm:grid-cols-[1.4fr_1fr_1fr] lg:py-14">
          <div><Logo light /><p className="mt-4 text-lg font-semibold italic">Find • Rent • Stay</p></div>
          {FOOTER.map((list) => <nav key={list[0][0]} aria-label="Footer"><ul className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-1">{list.map(([to, label]) => <li key={to}><Link to={to} className="font-medium text-[#d3e2f9] underline-offset-4 hover:text-white hover:underline">{label}</Link></li>)}</ul></nav>)}
        </div>
      </footer>}

      {!talking && !viewing && <nav aria-label="Quick links" className="print:hidden sticky bottom-0 z-30 grid auto-cols-fr grid-flow-col border-t border-line/70 bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px_rgb(8_43_112/.2)] backdrop-blur-md lg:hidden">
        {tabs.map(([to, label, Icon]) => <NavLink key={label} to={to} end={to === '/'} className={({ isActive }) => `flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-xs font-semibold ${isActive ? 'text-primary' : 'text-muted'}`}>{({ isActive }) => <>
          {to === '/post' ? <span className="-mt-6 grid size-13 place-items-center rounded-full border-4 border-card bg-primary text-white shadow-card"><Plus size={25} /></span>
            : <span className={`grid h-7 w-14 place-items-center rounded-full transition-colors ${isActive ? 'bg-sky' : ''}`}><Badge badgeContent={to === '/chat' ? counts.chats : 0} color="primary"><Icon size={22} /></Badge></span>}{label}</>}</NavLink>)}
      </nav>}
    </div>
  );
}
export const Loading = () => <div className="grid min-h-60 place-items-center"><CircularProgress aria-label="Loading" /></div>;
