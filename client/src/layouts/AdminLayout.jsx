import { Suspense, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Button, Drawer, IconButton } from '@mui/material';
import { Activity, BadgeCheck, CircleHelp, Flag, House, LayoutDashboard, ListTree, LogOut, Mail, Megaphone, Menu, ScrollText, Settings, Star, UserCog, UserRound, Users, X } from 'lucide-react';
import LookMenu from '../components/LookMenu';
import Logo from '../components/Logo';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { Loading } from './SiteLayout';

const WORK = [['/admin', 'Dashboard', LayoutDashboard], ['/admin/rooms', 'Rooms', House], ['/admin/students', 'Students', Users], ['/admin/reports', 'Reports', Flag], ['/admin/verifications', 'Verification', BadgeCheck], ['/admin/reviews', 'Reviews', Star], ['/admin/messages', 'Contact messages', Mail], ['/admin/activity', 'Requests', Activity]];
const SITE = [['/admin/announcements', 'Announcements', Megaphone], ['/admin/lists/cities', 'Cities, colleges, types', ListTree], ['/admin/faq', 'Common questions', CircleHelp], ['/admin/team', 'Admin team', UserCog], ['/admin/settings', 'Settings', Settings], ['/admin/audit', 'Audit log', ScrollText]];

export default function AdminLayout() {
  const { user, signOut, notify } = useApp();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  if (user === undefined) return <Loading />;
  if (!user) return <Navigate to="/login" replace state={{ from: pathname }} />;
  if (user.role === 'student') return <Navigate to="/" replace />;
  const logout = async () => { try { await api.logout(); signOut(); } catch (err) { notify(err.message, 'error'); } };
  const item = ([to, label, Icon]) => <NavLink key={to} to={to} end={to === '/admin'} onClick={() => setOpen(false)} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2 font-semibold ${isActive || (label.startsWith('Cities') && pathname.startsWith('/admin/lists')) ? 'bg-sky text-primary' : 'text-ink hover:bg-page'}`}><Icon size={20} />{label}</NavLink>;
  const menu = (
    <nav aria-label="Admin" className="flex min-h-full flex-col gap-0.5 p-3">
      {WORK.map(item)}
      {user.role === 'admin' && <><p className="mt-4 mb-1 px-3 text-sm text-muted">Website</p>{SITE.map(item)}</>}
      <div className="mt-auto border-t border-line pt-3">{item(['/admin/account', user.fullName, UserRound])}<button type="button" onClick={logout} className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 font-semibold hover:bg-page"><LogOut size={20} />Log out</button></div>
    </nav>
  );
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-line bg-card lg:flex"><div className="p-5 pb-2"><Logo /></div><div className="flex-1">{menu}</div></aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-line bg-card px-4 sm:px-6"><div className="flex items-center gap-2 lg:hidden"><IconButton onClick={() => setOpen(true)} aria-label="Open admin menu" edge="start"><Menu /></IconButton></div><strong className="mr-auto text-navy">{user.role === 'admin' ? 'Admin panel' : 'Moderator panel'}</strong><LookMenu /><Button component={Link} to="/" size="small">View website</Button></header>
        <main className="mx-auto max-w-6xl p-4 py-6 sm:p-6"><Suspense fallback={<Loading />}><Outlet /></Suspense></main>
      </div>
      <Drawer open={open} onClose={() => setOpen(false)}><div className="flex items-center justify-between p-3 pl-5"><Logo /><IconButton onClick={() => setOpen(false)} aria-label="Close menu"><X /></IconButton></div><div className="w-72 flex-1">{menu}</div></Drawer>
    </div>
  );
}
