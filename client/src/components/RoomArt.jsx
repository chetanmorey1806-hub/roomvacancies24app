import { memo } from 'react';

// Drawings for room types. They stand in for rooms without a photo, so they must never look like a real photo.
const TINT = {
  single: ['#e3efff', '#cfe1fa', '#075bc8'], shared: ['#dcebff', '#c3dafa', '#082b70'], '1bhk': ['#fff1d8', '#f6ddb0', '#075bc8'], '2bhk': ['#e1f3ee', '#c3e3d9', '#0d7a66'],
  '3bhk': ['#ece8ff', '#d6cffa', '#5140b8'], pg: ['#ffe7e0', '#f8cfc2', '#c2492b'], hostel: ['#e0f1fb', '#bfdff2', '#0b6b9c'], flat: ['#e6ecfb', '#cbd7f3', '#082b70'],
};
const Window = ({ x, y = 28, w = 52, h = 62 }) => <g><rect x={x} y={y} width={w} height={h} rx="4" fill="#fff" /><path d={`M${x + 5} ${y + 5}h${w / 2 - 7}v${h - 10}h-${w / 2 - 7}zM${x + w / 2 + 2} ${y + 5}h${w / 2 - 7}v${h - 10}h-${w / 2 - 7}z`} fill="#a9d0ff" /></g>;
const Bed = ({ x, y = 122, w = 120, c }) => <g><rect x={x} y={y - 26} width={w} height="46" rx="8" fill="#a8764c" /><rect x={x + 10} y={y - 14} width={w * 0.36} height="22" rx="8" fill="#fff" /><path d={`M${x - 4} ${y + 8}q0-9 10-9h${w - 12}q10 0 10 9v28h-${w + 8}z`} fill="#fff" /><path d={`M${x + w * 0.4} ${y - 1}h${w * 0.6 - 6}q10 0 10 9v28h-${w * 0.6 + 4}z`} fill={c} /><path d={`M${x} ${y + 36}h7v10h-7zM${x + w - 7} ${y + 36}h7v10h-7z`} fill="#6d4526" /></g>;
const Plant = ({ x, y = 168 }) => <g><path d={`M${x} ${y - 24}h22l-4 24h-14z`} fill="#fff" /><path d={`M${x + 11} ${y - 24}c-2-18-8-26-18-30M${x + 11} ${y - 24}c0-22 2-32 6-42M${x + 11} ${y - 24}c2-16 10-22 20-24`} fill="none" stroke="#2c7a55" strokeWidth="5" strokeLinecap="round" /></g>;
const Lamp = ({ x }) => <g><path d={`M${x + 11} 0h2v26h-2z`} fill="#082b70" /><path d={`M${x + 4} 26h16l8 18h-32z`} fill="#ffd27d" /></g>;
const Picture = ({ x, y = 34, c }) => <g><rect x={x} y={y} width="38" height="30" fill="#fff" stroke="#082b70" strokeWidth="3" /><path d={`M${x + 4} ${y + 25}l10-14 8 8 4-5 8 11z`} fill={c} /></g>;

const SCENE = {
  single: (c) => <><Window x={40} /><Picture x={196} c={c} /><Lamp x={130} /><Bed x={150} w={132} c={c} /><Plant x={60} /></>,
  shared: (c) => <><Window x={134} y={24} /><Bed x={22} w={112} c={c} /><Bed x={186} w={112} c="#5aa0f2" /><rect x="146" y="126" width="28" height="42" rx="3" fill="#a8764c" /><path d="M150 144h20" stroke="#6d4526" strokeWidth="3" /></>,
  '1bhk': (c) => <><Window x={34} /><Picture x={214} c={c} /><Lamp x={148} /><rect x="104" y="98" width="130" height="46" rx="14" fill={c} /><rect x="92" y="118" width="154" height="38" rx="12" fill={c} /><path d="M112 118h56v20h-56zM170 118h56v20h-56z" fill="#fff" opacity=".28" /><path d="M104 156h8v12h-8zM226 156h8v12h-8z" fill="#6d4526" /><Plant x={270} /><Plant x={44} /></>,
  '2bhk': (c) => <><path d="M160 0v160" stroke="#fff" strokeWidth="8" /><Window x={26} /><Lamp x={94} /><rect x="28" y="106" width="104" height="36" rx="12" fill={c} /><rect x="20" y="124" width="120" height="32" rx="10" fill={c} /><path d="M30 156h7v12h-7zM122 156h7v12h-7z" fill="#6d4526" /><Picture x={222} c={c} /><Bed x={184} w={112} c={c} /></>,
  '3bhk': (c) => <><path d="M108 0v160M212 0v160" stroke="#fff" strokeWidth="8" /><Picture x={34} c={c} /><Bed x={12} w={82} c={c} /><Lamp x={148} /><rect x="122" y="108" width="76" height="34" rx="10" fill={c} /><rect x="118" y="126" width="84" height="30" rx="8" fill={c} /><path d="M126 156h6v12h-6zM188 156h6v12h-6z" fill="#6d4526" /><Window x={242} w={44} /><Bed x={228} w={82} c="#8f80e0" /></>,
  pg: (c) => <><Window x={30} /><Lamp x={216} /><Bed x={28} w={110} c={c} /><rect x="178" y="112" width="112" height="8" rx="3" fill="#a8764c" /><path d="M188 120h7v48h-7zM273 120h7v48h-7z" fill="#6d4526" /><path d="M206 98h44c0 9-9 14-22 14s-22-5-22-14z" fill="#fff" /><path d="M216 92c-4-6 4-8 0-14M230 92c-4-6 4-8 0-14" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" /><path d="M260 94h14v18h-14z" fill={c} /></>,
  hostel: (c) => <><Window x={36} /><path d="M128 44h7v124h-7zM289 44h7v124h-7z" fill="#6d4526" /><path d="M132 78h160v10h-160zM132 142h160v10h-160z" fill="#a8764c" /><path d="M140 66h44v12h-44zM140 130h44v12h-44z" fill="#fff" /><path d="M186 62h100v16h-100z" fill={c} /><path d="M186 126h100v16h-100z" fill="#5aa0f2" /><path d="M268 88v80M286 88v80M268 102h18M268 120h18M268 138h18M268 156h18" stroke="#082b70" strokeWidth="3" /><Plant x={60} /></>,
  flat: (c) => <><path d="M28 72h70v96h-70z" fill="#fff" opacity=".7" /><path d="M232 54h66v114h-66z" fill="#fff" opacity=".7" /><path d="M104 22h122v146h-122z" fill={c} /><path d="M98 16h134v10h-134z" fill="#5aa0f2" />{[0, 1, 2].flatMap((r) => [0, 1, 2].map((k) => <rect key={`${r}${k}`} x={118 + k * 36} y={38 + r * 34} width="22" height="20" rx="2" fill={(r + k) % 2 ? '#ffd27d' : '#d6e8ff'} />))}<path d="M152 140h26v28h-26z" fill="#fff" /><path d="M40 86h14v14h-14zM70 86h14v14h-14zM40 114h14v14h-14zM70 114h14v14h-14zM244 70h14v14h-14zM272 70h14v14h-14zM244 98h14v14h-14zM272 98h14v14h-14z" fill="#a9c6ee" /></>,
};

function RoomArt({ type, className = '' }) {
  const kind = type in SCENE ? type : 'single';
  const [wall, floor, accent] = TINT[kind];
  return <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" className={`room-art size-full ${className}`} aria-hidden="true"><rect width="320" height="200" fill={wall} /><rect y="160" width="320" height="40" fill={floor} /><rect y="157" width="320" height="4" fill="#fff" />{SCENE[kind](accent)}</svg>;
}
export default memo(RoomArt);
