import { one, query } from '../config/db.js';
import { notBlocked } from './blocks.js';

// column: listing_id or subject_user_id. Only approved reviews count.
export async function rating(column, id) {
  const r = await one(`SELECT COUNT(*) AS count, AVG(rating) AS average FROM reviews WHERE ${column} = ? AND status = 'approved'`, [id]);
  return { count: r.count, average: r.count ? Math.round(r.average * 10) / 10 : null };
}

export async function approved(column, id, viewerId) {
  const rows = await query(`SELECT r.id, r.rating, r.body, r.created_at, r.author_id, p.full_name, p.photo FROM reviews r JOIN student_profiles p ON p.user_id = r.author_id
    WHERE r.${column} = ? AND r.status = 'approved' AND ${notBlocked('r.author_id')} ORDER BY r.id DESC LIMIT 50`, [id, viewerId, viewerId]);
  return rows.map((r) => ({ id: r.id, rating: r.rating, body: r.body, createdAt: r.created_at, mine: r.author_id === viewerId, author: { name: r.full_name, photo: r.photo } }));
}

// A visit that both sides agreed to and that took place, or a roommate connection at least a week old.
const PAIR_VISIT = `SELECT v.id FROM room_visit_requests v JOIN room_listings l ON l.id = v.listing_id WHERE v.status = 'completed' AND ((v.student_id = ? AND l.user_id = ?) OR (v.student_id = ? AND l.user_id = ?)) LIMIT 1`;
export const visitFor = (listingId, studentId) => one("SELECT id FROM room_visit_requests WHERE listing_id = ? AND student_id = ? AND status = 'completed' LIMIT 1", [listingId, studentId]);
export async function metStudent(me, other) {
  const visit = await one(PAIR_VISIT, [me, other, other, me]);
  if (visit) return { visitId: visit.id };
  const mates = await one("SELECT 1 AS yes FROM roommate_requests WHERE status = 'accepted' AND updated_at <= NOW() - INTERVAL 7 DAY AND ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)) LIMIT 1", [me, other, other, me]);
  return mates ? { visitId: null } : null;
}
