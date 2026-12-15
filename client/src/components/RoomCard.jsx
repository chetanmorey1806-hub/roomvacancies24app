import { memo } from 'react';
import { Link } from 'react-router-dom';
import { Chip, IconButton } from '@mui/material';
import { BedDouble, Heart, House, MapPin, Users } from 'lucide-react';
import RoomArt from './RoomArt';
import { useFavorite } from '../hooks/useFavorite';
import { beds, media, place, PREFERRED, rupees, STATUS } from '../utils/labels';

export function Cover({ name, type, label = true, alt = '', className = '' }) {
  return name
    ? <img src={media(name)} alt={alt} loading="lazy" className={`size-full object-cover ${className}`} />
    : <div className="relative size-full"><RoomArt type={type} />{label && <span className="absolute right-2.5 bottom-2.5 rounded-lg bg-black/55 px-2 py-0.5 text-xs font-semibold text-white">No photo</span>}</div>;
}

export function FavoriteButton({ room, onChange, className = '' }) {
  const { saved, toggle, busy } = useFavorite(room, onChange);
  return (
    <IconButton onClick={toggle} disabled={busy} aria-label={saved ? 'Remove from saved rooms' : 'Save room'} aria-pressed={saved} className={className}
      sx={{ bgcolor: 'background.paper', color: 'primary.main', boxShadow: 2, '&:hover, &.Mui-disabled': { bgcolor: 'background.paper' } }}>
      <Heart size={20} fill={saved ? 'currentColor' : 'none'} />
    </IconButton>
  );
}

const Detail = ({ icon: Icon, children }) => <li className="flex items-center gap-1.5"><Icon size={16} className="shrink-0" aria-hidden="true" /><span>{children}</span></li>;

function RoomCard({ room, to = `/rooms/${room.id}`, list = false, onUnsave, children }) {
  return (
    <article className={`group relative flex min-w-0 overflow-hidden rounded-2xl border border-line/60 bg-card shadow-card transition duration-200 hover:-translate-y-1 hover:shadow-lift has-[a:focus-visible]:outline-3 has-[a:focus-visible]:outline-[#5aa0f2] ${list ? 'flex-col sm:flex-row' : 'flex-col'}`}>
      <div className={`relative shrink-0 overflow-hidden ${list ? 'aspect-16/9 sm:aspect-auto sm:min-h-48 sm:w-72' : 'aspect-16/10'}`}>
        <div className="absolute inset-0 transition-transform duration-500 group-hover:scale-105"><Cover name={room.cover} type={room.category} /></div>
        {room.status !== 'active' && <Chip label={STATUS[room.status].label} color={STATUS[room.status].color} size="small" sx={{ position: 'absolute', left: 10, top: 10, fontWeight: 700, ...(room.status === 'draft' && { bgcolor: 'background.paper' }) }} />}
        {room.verified && <Chip label="Verified" color="success" size="small" sx={{ position: 'absolute', left: 10, bottom: 10, fontWeight: 700 }} />}
      </div>
      {room.saved !== undefined && <div className={`absolute top-2 right-2 z-10 ${list ? 'sm:top-3 sm:right-3' : ''}`}><FavoriteButton room={room} onChange={(saved) => !saved && onUnsave?.()} /></div>}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-4">
        <h3 className={`wrap-anywhere ${list ? 'sm:pr-12' : ''}`}><Link to={to} translate="no" className="after:absolute after:inset-0 focus-visible:outline-none">{room.title}</Link></h3>
        <p className="flex items-center gap-1 text-muted"><MapPin size={17} className="shrink-0 text-primary" aria-hidden="true" /><span className="wrap-anywhere">{place(room.area, room.city) || 'Location not added'}</span></p>
        <ul className="mt-1 flex flex-wrap gap-x-3.5 gap-y-1 text-sm font-medium text-muted">
          <Detail icon={House}>{room.categoryName}</Detail><Detail icon={BedDouble}>{beds(room.availableBeds)}</Detail><Detail icon={Users}>{PREFERRED[room.preferredGender]}</Detail>{room.distanceKm != null && <Detail icon={MapPin}>{`${room.distanceKm} km away`}</Detail>}</ul>
        <p className="mt-auto pt-2 text-[1.35rem] font-extrabold text-primary">{room.rent ? <>{rupees(room.rent)} <span className="text-sm font-medium text-muted">per person / month</span></> : 'Rent not added'}</p>
        {children && <div className="relative z-10 mt-2 flex flex-wrap gap-2 border-t border-line pt-3">{children}</div>}
      </div>
    </article>
  );
}
export default memo(RoomCard);
