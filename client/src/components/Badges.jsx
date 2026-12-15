import { Chip } from '@mui/material';
import { BadgeCheck } from 'lucide-react';

// Each badge names exactly what was checked.
export default function Badges({ student }) {
  const found = [[student.emailVerified, 'Email verified'], [student.collegeEmailVerified, 'College email verified'], [student.idVerified, 'Student ID checked']].filter(([on]) => on);
  return found.length ? <span className="flex flex-wrap gap-1.5">{found.map(([, label]) => <Chip key={label} size="small" color="success" variant="outlined" icon={<BadgeCheck size={15} />} label={label} />)}</span> : null;
}
