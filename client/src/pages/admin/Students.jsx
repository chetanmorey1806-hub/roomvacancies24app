import { Link } from 'react-router-dom';
import { Chip } from '@mui/material';
import Person from '../../components/Person';
import { place, shortDate } from '../../utils/labels';
import { Filter, Item, Items, Page, SearchBox, useList } from './parts';

export const ACCOUNT = { active: ['Active', 'success'], suspended: ['Suspended', 'error'], deactivated: ['Deactivated', 'default'] };
export default function Students() {
  const list = useList('students');
  const { query, set } = list;
  return (
    <Page title="Students"><div className="mb-5 grid gap-4"><SearchBox label="Name, email, mobile or college" value={query.q} onSearch={(q) => set({ q })} /><Filter value={query.status} onChange={(status) => set({ status })} options={[['', 'All'], ['active', 'Active'], ['suspended', 'Suspended'], ['deactivated', 'Deactivated']]} /></div>
      <Items list={list} empty="No students here.">{(s) => (
        <Item key={s.id}><Link to={`/admin/students/${s.id}`} className="flex items-center gap-4"><Person name={s.name} photo={s.photo} /><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2"><strong className="wrap-anywhere text-navy">{s.name}</strong><Chip size="small" label={ACCOUNT[s.status][0]} color={ACCOUNT[s.status][1]} />{s.openReports > 0 && <Chip size="small" color="warning" label={`${s.openReports} open reports`} />}</span><span className="block wrap-anywhere text-muted">{place(s.email, s.mobile)}</span><span className="block text-sm text-muted">{place(s.college, s.city)}, joined {shortDate(s.joinedAt)}, {s.rooms} rooms</span></span></Link></Item>)}</Items>
    </Page>
  );
}
