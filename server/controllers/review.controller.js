import { one, query } from '../config/db.js';
import { blockBetween } from '../models/blocks.js';
import * as listings from '../models/listings.js';
import * as reviews from '../models/reviews.js';
import * as users from '../models/users.js';
import { AppError } from '../utils/errors.js';
import { ok } from '../utils/respond.js';

// Finds what is being reviewed, as this student is allowed to see it.
async function subject(type, id, req) {
  if (type === 'listing') {
    const row = await listings.detail(String(id), req.user) && await listings.rowByPublicId(String(id));
    if (!row) throw new AppError(404, 'This room is no longer listed.');
    return { column: 'listing_id', id: row.id, own: row.user_id === req.user.id, met: async () => { const v = await reviews.visitFor(row.id, req.user.id); return v && { visitId: v.id }; } };
  }
  const userId = Number(id);
  if (!Number.isInteger(userId) || userId < 1) throw new AppError(404, 'This student no longer exists.');
  const met = () => reviews.metStudent(req.user.id, userId);
  // Someone with a hidden profile can still be reviewed by a student who met them.
  const visible = await users.publicProfile(userId, req.user.id) || (!await blockBetween(userId, req.user.id) && await met());
  if (!visible) throw new AppError(404, 'This profile is private or no longer exists.');
  return { column: 'subject_user_id', id: userId, own: userId === req.user.id, met };
}

export async function list(req, res) {
  const { type, id } = req.input;
  const s = await subject(type, id, req);
  const mine = await one(`SELECT id, status FROM reviews WHERE author_id = ? AND ${s.column} = ?`, [req.user.id, s.id]);
  ok(res, { rating: await reviews.rating(s.column, s.id), items: await reviews.approved(s.column, s.id, req.user.id), mine, canReview: !s.own && !mine && Boolean(await s.met()) });
}

export async function create(req, res) {
  const { type, id, rating, body } = req.input;
  const s = await subject(type, id, req);
  const met = !s.own && await s.met();
  if (!met) throw new AppError(403, type === 'listing' ? 'You can review a room after a confirmed visit is marked as done.' : 'You can review a student after a visit is marked as done, or a week after you connect as roommates.');
  try {
    await query('INSERT INTO reviews SET ?', [{ author_id: req.user.id, [s.column]: s.id, visit_request_id: met.visitId, rating, body }]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new AppError(409, 'You have already reviewed this. Delete your old review to write a new one.');
    throw err;
  }
  ok(res, {}, 201);
}

export async function mine(req, res) {
  const rows = await query(`SELECT r.*, l.public_id, l.title, l.deleted_at, p.full_name FROM reviews r LEFT JOIN room_listings l ON l.id = r.listing_id
    LEFT JOIN student_profiles p ON p.user_id = r.subject_user_id WHERE r.author_id = ? ORDER BY r.id DESC`, [req.user.id]);
  ok(res, { items: rows.map((r) => ({
    id: r.id, rating: r.rating, body: r.body, status: r.status, note: r.status === 'rejected' ? r.admin_note : null, createdAt: r.created_at,
    about: r.listing_id ? { type: 'listing', name: r.title, link: r.deleted_at ? null : `/rooms/${r.public_id}` } : { type: 'user', name: r.full_name, link: `/students/${r.subject_user_id}` },
  })) });
}

export async function remove(req, res) {
  const { affectedRows } = await query('DELETE FROM reviews WHERE id = ? AND author_id = ?', [Number(req.params.id) || 0, req.user.id]);
  if (!affectedRows) throw new AppError(404, 'This review no longer exists.');
  ok(res);
}
