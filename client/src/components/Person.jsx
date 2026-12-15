import { Avatar } from '@mui/material';
import { media } from '../utils/labels';

export default function Person({ name, photo, size = 44, online }) {
  return (
    <span className="relative inline-block shrink-0">
      <Avatar src={photo ? media(photo) : undefined} alt="" sx={{ width: size, height: size, bgcolor: 'primary.main', fontWeight: 700 }}>{name[0].toUpperCase()}</Avatar>
      {online && <span className="absolute right-0 bottom-0 size-3 rounded-full border-2 border-white bg-success"><span className="sr-only">Online</span></span>}
    </span>
  );
}
