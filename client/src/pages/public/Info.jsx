import { Link } from 'react-router-dom';
import { Button } from '@mui/material';
import { Compass } from 'lucide-react';
import { Empty } from '../../components/Feedback';

const Text = ({ title, children }) => <article className="wrap max-w-3xl py-9 [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:text-xl [&_li]:mb-2 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5"><h1 className="mb-5">{title}</h1>{children}</article>;

export const About = () => (
  <Text title="About RoomVacancy24">
    <p>RoomVacancy24 helps students find a place to live. If your room has a free bed, post it. If you need a room, search by city, area or college and talk to the students who already live there.</p>
    <h2>Who can use it</h2><p>Any student aged 16 or over. Room details and contact numbers are visible only after you register.</p>
    <h2>What we do not do</h2><p>We are not agents, we do not own the rooms, and we do not take rent or deposits. A room is checked by us only if it shows a Verified badge.</p>
    <p><Link to="/contact" className="link">Contact us</Link> with questions or problems.</p>
  </Text>
);
export const Safety = () => (
  <Text title="Safety tips">
    <h2>Before you visit</h2><ul><li>Call first and ask who lives there, what the rent covers and why the bed is free.</li><li>Tell a friend or family member where you are going. Take someone with you if you can.</li><li>Go during the day.</li></ul>
    <h2>Before you pay</h2><ul><li>Never pay a deposit, token or “visit fee” for a room you have not seen.</li><li>Meet the owner or check the rent agreement. The person taking money should be named in it.</li><li>Pay by bank transfer or UPI and ask for a written receipt.</li><li>Never share an OTP, UPI PIN or password with anyone.</li></ul>
    <h2>If something is wrong</h2><ul><li>Use Report on a room, profile, message or review. Our team checks every report.</li><li>Block a student to stop all contact.</li></ul>
    <h2>What the badges mean</h2><ul><li>Email verified: the student entered a code sent to that address.</li><li>College email verified: the code went to a college address.</li><li>Student ID checked: our team compared an ID card with the profile.</li><li>Verified room: our team checked a document that shows the address. We do not visit rooms, so still see it yourself.</li></ul>
    <h2>Warning signs</h2><ul><li>Rent far below other rooms in the same area.</li><li>Pressure to pay today because “others are waiting”.</li><li>Refusing a visit or a phone call.</li></ul>
    <h2>In an emergency</h2><p>Call <a href="tel:112" className="link">112</a>. For online payment fraud, call <a href="tel:1930" className="link">1930</a>.</p>
  </Text>
);
export const Terms = () => (
  <Text title="Terms and privacy">
    <h2>Using RoomVacancy24</h2><ul><li>Give true details about yourself and your room.</li><li>Post only rooms you live in or have permission to list.</li><li>We may remove posts or suspend accounts that are false, abusive or illegal.</li><li>You decide whether to rent a room. Check it yourself before paying.</li></ul>
    <h2>What we store</h2><p>Your registration and profile details, the rooms and photos you post, rooms you save or view, your roommate preferences and requests, and the messages and photos you send in chat or through the contact form. Passwords are stored only as a one-way hash.</p><p>If you ask for a badge, we keep the photo of your document privately until our team decides, then delete it.</p>
    <h2>What others see</h2><ul><li>Registered students see your name, photo, college, course and city. You can hide your profile.</li><li>Your mobile number and exact address are shown on a room only if you choose so.</li><li>If you turn on roommate matching, students in your city see your answers and budget.</li><li>Chat messages are visible only to the two students in the chat. If one of them reports a message, our team can read that message.</li><li>Community posts are visible to every registered student.</li><li>Expenses are visible only to the students who share them. Your budget and checklist are visible only to you.</li><li>Reviews show the writer’s name after our team approves them.</li><li>Your email and date of birth are never shown to other students.</li><li>Visitors who are not logged in see only a room’s title, area, rent and first photo.</li></ul>
    <h2>Deleting your data</h2><p>Delete your account any time in Account settings. This removes your profile, rooms, photos, requests and chat messages.</p>
  </Text>
);
export const NotFound = () => <div className="wrap py-10"><Empty icon={Compass} title="Page not found" action={<Button component={Link} to="/" variant="contained">Go to home</Button>}>The link may be old or mistyped.</Empty></div>;
