import { one, query, transaction } from '../config/db.js';
import { AppError } from '../utils/errors.js';
import { ok } from '../utils/respond.js';

export async function list(req, res) {
  ok(res, { items: await query('SELECT u.id, p.full_name AS name, p.photo FROM user_blocks b JOIN users u ON u.id = b.blocked_id JOIN student_profiles p ON p.user_id = u.id WHERE b.blocker_id = ? ORDER BY b.created_at DESC', [req.user.id]) });
}

// Blocking also closes every open request between the two students. The other student is not told.
export async function add(req, res) {
  const [me, other] = [req.user.id, req.input.userId];
  if (me === other) throw new AppError(400, 'You cannot block yourself.');
  if (!await one("SELECT id FROM users WHERE id = ? AND role = 'student'", [other])) throw new AppError(404, 'This student no longer exists.');
  await transaction(async (conn) => {
    await query('INSERT IGNORE INTO user_blocks (blocker_id, blocked_id) VALUES (?, ?)', [me, other], conn);
    await query("UPDATE roommate_requests SET status = 'cancelled' WHERE active_key = 1 AND ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))", [me, other, other, me], conn);
    await query(`UPDATE room_visit_requests v JOIN room_listings l ON l.id = v.listing_id SET v.status = 'cancelled'
      WHERE v.active_key = 1 AND ((v.student_id = ? AND l.user_id = ?) OR (v.student_id = ? AND l.user_id = ?))`, [me, other, other, me], conn);
  });
  ok(res, {}, 201);
}

export async function remove(req, res) {
  await query('DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?', [req.user.id, Number(req.params.id) || 0]);
  ok(res);
}
