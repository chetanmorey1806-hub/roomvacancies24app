import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import SiteLayout, { Loading } from '../layouts/SiteLayout';
import Home from '../pages/public/Home';
import { About, NotFound, Safety, Terms } from '../pages/public/Info';

const Contact = lazy(() => import('../pages/public/Contact'));
const Login = lazy(() => import('../pages/auth/Login'));
const Register = lazy(() => import('../pages/auth/Register'));
const VerifyEmail = lazy(() => import('../pages/auth/VerifyEmail'));
const ForgotPassword = lazy(() => import('../pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('../pages/auth/ResetPassword'));
const FindRooms = lazy(() => import('../pages/rooms/FindRooms'));
const RoomDetails = lazy(() => import('../pages/rooms/RoomDetails'));
const PostRoom = lazy(() => import('../pages/rooms/PostRoom'));
const MyRooms = lazy(() => import('../pages/rooms/MyRooms'));
const SavedRooms = lazy(() => import('../pages/rooms/SavedRooms'));
const Profile = lazy(() => import('../pages/student/Profile'));
const Settings = lazy(() => import('../pages/student/Settings'));
const FindRoommates = lazy(() => import('../pages/roommates/FindRoommates'));
const RoommatePreferences = lazy(() => import('../pages/roommates/Preferences'));
const Requests = lazy(() => import('../pages/requests/Requests'));
const ChatList = lazy(() => import('../pages/chat/ChatList'));
const Conversation = lazy(() => import('../pages/chat/Conversation'));
const Notifications = lazy(() => import('../pages/student/Notifications'));
const StudentView = lazy(() => import('../pages/student/StudentView'));
const Verification = lazy(() => import('../pages/student/Verification'));
const MyReviews = lazy(() => import('../pages/student/MyReviews'));
const Expenses = lazy(() => import('../pages/expenses/Expenses'));
const Moving = lazy(() => import('../pages/student/Moving'));
const Compare = lazy(() => import('../pages/rooms/Compare'));
const Recent = lazy(() => import('../pages/rooms/Recent'));
const AdminLayout = lazy(() => import('../layouts/AdminLayout'));
const part = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const Community = part(() => import('../pages/community/Community'), 'Community');
const Post = part(() => import('../pages/community/Community'), 'Post');
const queues = () => import('../pages/admin/Queues');
const site = () => import('../pages/admin/Site');
const A = {
  Dashboard: lazy(() => import('../pages/admin/Dashboard')), Rooms: lazy(() => import('../pages/admin/Rooms')), Room: lazy(() => import('../pages/admin/Room')), Students: lazy(() => import('../pages/admin/Students')), Student: lazy(() => import('../pages/admin/Student')),
  Reports: part(queues, 'Reports'), Verifications: part(queues, 'Verifications'), Reviews: part(queues, 'AdminReviews'), Messages: part(queues, 'Messages'), Activity: part(queues, 'ActivityPage'),
  Lists: part(site, 'Lists'), Faq: part(site, 'Faq'), Announcements: part(site, 'Announcements'), Settings: part(site, 'AdminSettings'), Team: part(site, 'Team'), Audit: part(site, 'Audit'), Account: part(site, 'AdminAccount'),
};
const ADMIN = [['rooms', A.Rooms], ['rooms/:id', A.Room], ['students', A.Students], ['students/:id', A.Student], ['reports', A.Reports], ['verifications', A.Verifications], ['reviews', A.Reviews], ['messages', A.Messages], ['activity', A.Activity]];
const ADMIN_ONLY = [['lists/:kind', A.Lists], ['faq', A.Faq], ['announcements', A.Announcements], ['settings', A.Settings], ['team', A.Team], ['audit', A.Audit]];

function AdminOnly() {
  return useApp().user.role === 'admin' ? <Outlet /> : <Navigate to="/admin" replace />;
}
function Members() {
  const { user, leftByChoice } = useApp();
  const location = useLocation();
  if (user === undefined) return <Loading />;
  if (!user && leftByChoice.current) return <Navigate to="/" replace />;
  if (user && user.role !== 'student') return <Navigate to="/admin" replace />;
  return user ? <Outlet /> : <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
}
// After login this sends the student on to the page they first asked for; after registering, to the code page first.
function Guests() {
  const { user } = useApp();
  const { state, pathname } = useLocation();
  if (user === undefined) return <Loading />;
  if (user && pathname === '/register' && !user.emailVerified) return <Navigate to="/verify-email" replace state={state} />;
  if (user && user.role !== 'student') return <Navigate to={state?.from?.startsWith('/admin') ? state.from : '/admin'} replace />;
  return user ? <Navigate to={state?.from?.startsWith('/admin') ? '/rooms' : state?.from ?? '/rooms'} replace /> : <Outlet />;
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<SiteLayout />}>
        <Route index element={<Home />} />
        <Route path="about" element={<About />} />
        <Route path="safety" element={<Safety />} />
        <Route path="terms" element={<Terms />} />
        <Route path="contact" element={<Contact />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route element={<Guests />}>
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="forgot-password" element={<ForgotPassword />} />
        </Route>
        <Route element={<Members />}>
          <Route path="verify-email" element={<VerifyEmail />} />
          <Route path="rooms" element={<FindRooms />} />
          <Route path="rooms/:id" element={<RoomDetails />} />
          <Route path="post" element={<PostRoom key="new" />} />
          <Route path="rooms/:id/edit" element={<PostRoom key="edit" />} />
          <Route path="my-rooms" element={<MyRooms />} />
          <Route path="saved" element={<SavedRooms />} />
          <Route path="roommates" element={<FindRoommates />} />
          <Route path="roommates/preferences" element={<RoommatePreferences />} />
          <Route path="requests" element={<Requests />} />
          <Route path="chat" element={<ChatList />} />
          <Route path="chat/:id" element={<Conversation />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="expenses" element={<Expenses />} />
          <Route path="moving" element={<Moving />} />
          <Route path="compare" element={<Compare />} />
          <Route path="recent" element={<Recent />} />
          <Route path="community" element={<Community />} />
          <Route path="community/:id" element={<Post />} />
          <Route path="verification" element={<Verification />} />
          <Route path="reviews" element={<MyReviews />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<Settings />} />
          <Route path="students/:id" element={<StudentView />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="admin" element={<Suspense fallback={<Loading />}><AdminLayout /></Suspense>}>
        <Route index element={<A.Dashboard />} />
        {ADMIN.map(([path, Page]) => <Route key={path} path={path} element={<Page />} />)}
        <Route element={<AdminOnly />}>{ADMIN_ONLY.map(([path, Page]) => <Route key={path} path={path} element={<Page />} />)}</Route>
        <Route path="account" element={<A.Account />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
