import path from 'node:path';
import { env } from '../../config/env.js';
import { one, query, transaction } from '../../config/db.js';
import { discardPrivate } from '../../middleware/upload.js';
import * as listings from '../../models/listings.js';
import { audit } from '../../services/audit.js';
import { sendAccountNotice } from '../../services/mail.js';
import { notify } from '../../services/notify.js';
import { endAllSessions } from '../../services/sessions.js';
import { disconnectUser } from '../../sockets/index.js';
import { AppError } from '../../utils/errors.js';
import { ok } from '../../utils/respond.js';
import { announce, later } from '../listing.controller.js';
import { eraseAccount } from '../student.controller.js';
import { like, numberParam, paged } from './shared.js';

const changed = (result) => { if (!result.affectedRows) throw new AppError(409, 'This was just changed. Reload and try again.'); };
async function sendPrivate(res, name) {
  res.set('Cache-Control', 'private, no-store');
  await new Promise((resolve, reject) => { res.sendFile(path.basename(name), { root: env.privateDir, cacheControl: false }, (err) => (err ? reject(new AppError(404, 'This photo is no longer stored.')) : resolve())); });
}

/* Students */
const STUDENT = `SELECT u.id, u.email, u.mobile, u.status, u.suspended_reason AS suspendedReason, u.email_verified_at IS NOT NULL AS emailVerified, u.created_at AS joinedAt, u.last_login_at AS lastLoginAt, p.full_name AS name, p.photo,
  p.course, p.gender, p.college_email AS collegeEmail, p.id_verified_at IS NOT NULL AS idVerified, g.name AS college, c.name AS city,
  (SELECT COUNT(*) FROM room_listings l WHERE l.user_id = u.id AND l.deleted_at IS NULL AND l.status <> 'draft') AS rooms,
  (SELECT COUNT(*) FROM reports r WHERE r.target_type = 'user' AND r.target_id = u.id AND r.active_key = 1) AS openReports`;
const STUDENT_FROM = 'FROM users u JOIN student_profiles p ON p.user_id = u.id LEFT JOIN colleges g ON g.id = p.college_id LEFT JOIN cities c ON c.id = p.city_id';
export async function students(req, res) {
  const { q, status, page } = req.input;
  const where = ["u.role = 'student'", "u.status <> 'deleted'"];
  const args = [];
  if (q) { where.push("CONCAT_WS(' ', p.full_name, u.email, u.mobile, g.name) LIKE ?"); args.push(like(q)); }
  if (status) { where.push('u.status = ?'); args.push(status); }
  ok(res, await paged(STUDENT, STUDENT_FROM, where, args, 'u.id DESC', page));
}
async function findStudent(id) {
  const student = await one(`${STUDENT} ${STUDENT_FROM} WHERE u.id = ? AND u.role = 'student' AND u.status <> 'deleted'`, [id]);
  if (!student) throw new AppError(404, 'This student no longer exists.');
  return student;
}
export async function student(req, res) {
  const found = await findStudent(numberParam(req));
  ok(res, { student: found,
    rooms: await query("SELECT public_id AS id, title, status FROM room_listings WHERE user_id = ? AND deleted_at IS NULL AND status <> 'draft' ORDER BY id DESC LIMIT 50", [found.id]),
    reports: await query(`SELECT r.id, r.target_type AS type, r.reason, r.details, r.status, r.created_at AS createdAt FROM reports r WHERE (r.target_type = 'user' AND r.target_id = ?)
      OR (r.target_type = 'listing' AND r.target_id IN (SELECT id FROM room_listings WHERE user_id = ?)) OR (r.target_type = 'post' AND r.target_id IN (SELECT id FROM community_posts WHERE author_id = ?)) OR (r.target_type = 'message' AND r.target_id IN (SELECT id FROM messages WHERE sender_id = ?)) ORDER BY r.id DESC LIMIT 50`, [found.id, found.id, found.id, found.id]) });
}
export async function changeStudent(req, res) {
  const s = await findStudent(numberParam(req));
  const { action, reason } = req.input;
  await transaction(async (conn) => {
    if (action === 'suspend') {
      changed(await query("UPDATE users SET status = 'suspended', suspended_reason = ? WHERE id = ? AND status IN ('active', 'deactivated')", [reason, s.id], conn));
      await endAllSessions(s.id, conn);
    } else if (action === 'activate') changed(await query("UPDATE users SET status = 'active', suspended_reason = NULL WHERE id = ? AND status = 'suspended'", [s.id], conn));
    else changed(await query('UPDATE student_profiles SET id_verified_at = NULL WHERE user_id = ? AND id_verified_at IS NOT NULL', [s.id], conn));
    await audit(req, `student.${action}`, 'user', s.id, reason ? { reason } : null, conn);
  });
  if (action === 'suspend') { disconnectUser(s.id); later(sendAccountNotice(s.email, 'Your RoomVacancy24 account is suspended', `Reason: ${reason}\n\nYour profile and rooms are hidden. If you think this is a mistake, write to us here:`)); }
  if (action === 'activate') later(sendAccountNotice(s.email, 'Your RoomVacancy24 account is active again', 'You can log in again. Questions? Write to us here:'));
  if (action === 'unverify') later(notify(s.id, { type: 'verification', title: 'Your student ID badge was removed', body: reason, link: '/verification' }));
  ok(res, { student: await findStudent(s.id) });
}
export async function removeStudent(req, res) {
  const s = await findStudent(numberParam(req));
  await eraseAccount(s.id);
  await audit(req, 'student.delete', 'user', s.id);
  ok(res);
}

/* Rooms. `flags` are reasons to look closer, worked out from the data. They never hide a room on their own. */
const CITY_MEAN = `(SELECT AVG(x.rent) FROM room_listings x WHERE x.city_id = l.city_id AND x.category_id = l.category_id AND x.status = 'active' AND x.deleted_at IS NULL AND x.id <> l.id HAVING COUNT(*) >= 5)`;
const FLAGS = {
  reported: "EXISTS (SELECT 1 FROM reports r WHERE r.target_type = 'listing' AND r.target_id = l.id AND r.active_key = 1)",
  cheap: `l.rent < 0.4 * ${CITY_MEAN}`,
  copied: "(CHAR_LENGTH(l.description) >= 40 AND EXISTS (SELECT 1 FROM room_listings x WHERE x.description = l.description AND x.user_id <> l.user_id AND x.deleted_at IS NULL))",
  advance: "l.description REGEXP '(pay|send|transfer).{0,30}(advance|token|deposit|booking)|(advance|token|booking).{0,30}(gpay|google pay|phonepe|paytm|upi)'",
  many: "(SELECT COUNT(*) FROM room_listings x WHERE x.user_id = l.user_id AND x.deleted_at IS NULL AND x.status IN ('active', 'pending')) >= 5",
};
const ROOM = `SELECT l.public_id AS id, l.title, l.status, l.rent, l.verified_at IS NOT NULL AS verified, l.review_note AS reviewNote, l.created_at AS createdAt, l.updated_at AS updatedAt, c.name AS city, a.name AS area, k.name AS category, p.full_name AS owner, l.user_id AS ownerId,
  (SELECT file_name FROM room_images i WHERE i.listing_id = l.id AND i.media_type = 'image' ORDER BY sort_order, id LIMIT 1) AS cover, ${Object.entries(FLAGS).map(([k, sql]) => `${sql} AS flag_${k}`).join(', ')}`;
const ROOM_FROM = 'FROM room_listings l JOIN users u ON u.id = l.user_id JOIN student_profiles p ON p.user_id = l.user_id JOIN room_categories k ON k.id = l.category_id LEFT JOIN cities c ON c.id = l.city_id LEFT JOIN areas a ON a.id = l.area_id';
const presentRoom = (r) => ({ ...Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith('flag_'))), flags: Object.keys(FLAGS).filter((k) => r[`flag_${k}`]) });
export async function rooms(req, res) {
  const { q, status, check, page } = req.input;
  const where = ['l.deleted_at IS NULL', status ? 'l.status = ?' : "l.status <> 'draft'"];
  const args = status ? [status] : [];
  if (q) { where.push("CONCAT_WS(' ', l.public_id, l.title, c.name, a.name, p.full_name) LIKE ?"); args.push(like(q)); }
  if (check) where.push(`l.status IN ('active', 'pending') AND (${Object.values(FLAGS).join(' OR ')})`);
  const result = await paged(ROOM, ROOM_FROM, where, args, 'l.updated_at DESC, l.id DESC', page);
  ok(res, { ...result, items: result.items.map(presentRoom) });
}
async function findRoom(req) {
  const row = await listings.rowByPublicId(req.params.id);
  if (!row) throw new AppError(404, 'This room no longer exists.');
  return row;
}
export async function room(req, res) {
  const row = await findRoom(req);
  const listing = await listings.detail(row.public_id, { id: req.user.id, staff: true });
  const summary = presentRoom(await one(`${ROOM} ${ROOM_FROM} WHERE l.id = ?`, [row.id]));
  ok(res, { listing: { ...listing, flags: summary.flags, ownerId: row.user_id },
    reports: await query("SELECT r.id, r.reason, r.details, r.status, r.created_at AS createdAt, p.full_name AS reporter FROM reports r JOIN student_profiles p ON p.user_id = r.reporter_id WHERE r.target_type = 'listing' AND r.target_id = ? ORDER BY r.id DESC LIMIT 50", [row.id]) });
}
export async function approveRoom(req, res) {
  const row = await findRoom(req);
  await transaction(async (conn) => {
    changed(await query("UPDATE room_listings SET status = 'active', review_note = NULL, published_at = COALESCE(published_at, NOW()) WHERE id = ? AND status IN ('pending', 'rejected')", [row.id], conn));
    await audit(req, 'listing.approve', 'listing', row.id, { title: row.title }, conn);
  });
  await room(req, res);
  later(notify(row.user_id, { type: 'listing_approved', title: 'Your room is approved', body: `${row.title}. Students can see it now.`, link: `/rooms/${row.public_id}` }));
  if (!row.published_at) later(listings.detail(row.public_id, { id: row.user_id }).then((l) => l && announce(l, row.user_id)));
}
export async function rejectRoom(req, res) {
  const row = await findRoom(req);
  const { reason } = req.input;
  const waiting = await query('SELECT student_id AS id FROM room_visit_requests WHERE listing_id = ? AND active_key = 1', [row.id]);
  await transaction(async (conn) => {
    changed(await query("UPDATE room_listings SET status = 'rejected', review_note = ?, verified_at = NULL WHERE id = ? AND status IN ('pending', 'active', 'paused', 'filled')", [reason, row.id], conn));
    await query("UPDATE room_visit_requests SET status = 'cancelled' WHERE listing_id = ? AND active_key = 1", [row.id], conn);
    await audit(req, 'listing.reject', 'listing', row.id, { title: row.title, reason }, conn);
  });
  await room(req, res);
  later(notify(row.user_id, { type: 'listing_rejected', title: row.status === 'pending' ? 'Your room was not approved' : 'Your room was taken down', body: `${row.title}. Reason: ${reason}`, link: '/my-rooms' }));
  later(Promise.all(waiting.map((w) => notify(w.id, { type: 'visit_cancel', title: 'A room you asked about was removed', body: row.title, link: '/requests' }))));
}
export async function verifyRoom(req, res) {
  const row = await findRoom(req);
  const { verified } = req.input;
  if (verified && !['active', 'paused', 'pending'].includes(row.status)) throw new AppError(409, 'Only an open room can be verified.');
  await transaction(async (conn) => {
    await query('UPDATE room_listings SET verified_at = ? WHERE id = ?', [verified ? new Date() : null, row.id], conn);
    await audit(req, verified ? 'listing.verify' : 'listing.unverify', 'listing', row.id, { title: row.title }, conn);
  });
  await room(req, res);
  later(notify(row.user_id, { type: 'verification', title: verified ? 'Your room is verified' : 'The Verified badge was removed from your room', body: row.title, link: `/rooms/${row.public_id}` }));
}

/* Reports. The message text is loaded only for a message that a member of that chat reported. */
async function describe(r) {
  if (r.type === 'listing') {
    const l = await one('SELECT l.public_id, l.title, l.status, l.deleted_at, l.user_id, p.full_name FROM room_listings l JOIN student_profiles p ON p.user_id = l.user_id WHERE l.id = ?', [r.target_id]);
    return l && { title: l.title, roomId: l.deleted_at ? null : l.public_id, status: l.deleted_at ? 'deleted' : l.status, userId: l.user_id, userName: l.full_name };
  }
  if (r.type === 'user') { const u = await one('SELECT u.id, u.status, p.full_name FROM users u JOIN student_profiles p ON p.user_id = u.id WHERE u.id = ?', [r.target_id]); return u && { title: u.full_name, userId: u.id, userName: u.full_name, status: u.status }; }
  if (r.type === 'message') { const m = await one('SELECT m.body, m.image, m.sender_id, p.full_name FROM messages m JOIN student_profiles p ON p.user_id = m.sender_id WHERE m.id = ?', [r.target_id]); return m && { title: m.body, hasImage: Boolean(m.image), userId: m.sender_id, userName: m.full_name }; }
  if (r.type === 'post') { const c = await one('SELECT c.body, c.author_id, c.deleted_at, p.full_name FROM community_posts c JOIN student_profiles p ON p.user_id = c.author_id WHERE c.id = ?', [r.target_id]); return c && { title: c.body, userId: c.author_id, userName: c.full_name, status: c.deleted_at ? 'deleted' : 'active', canRemove: !c.deleted_at }; }
  const v = await one('SELECT v.id, v.body, v.rating, v.status, v.author_id, p.full_name FROM reviews v JOIN student_profiles p ON p.user_id = v.author_id WHERE v.id = ?', [r.target_id]);
  return v && { title: `${v.rating}/5: ${v.body}`, reviewId: v.id, status: v.status, userId: v.author_id, userName: v.full_name };
}
export async function reports(req, res) {
  const { status, page } = req.input;
  const result = await paged(`SELECT r.id, r.target_type AS type, r.target_id, r.reason, r.details, r.status, r.admin_note AS note, r.created_at AS createdAt, r.reporter_id AS reporterId, p.full_name AS reporter, h.full_name AS handledBy`,
    'FROM reports r JOIN student_profiles p ON p.user_id = r.reporter_id LEFT JOIN student_profiles h ON h.user_id = r.handled_by', status ? ['r.status = ?'] : [], status ? [status] : [], 'r.active_key = 1 DESC, r.id DESC', page);
  ok(res, { ...result, items: await Promise.all(result.items.map(async ({ target_id: targetId, ...r }) => ({ ...r, target: await describe({ type: r.type, target_id: targetId }) }))) });
}
export async function removeReportedPost(req, res) {
  const row = await one("SELECT target_id FROM reports WHERE id = ? AND target_type = 'post'", [numberParam(req)]);
  if (!row) throw new AppError(404, 'This post no longer exists.');
  await transaction(async (conn) => {
    changed(await query('UPDATE community_posts SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL', [row.target_id], conn));
    await audit(req, 'post.delete', 'post', row.target_id, null, conn);
  });
  ok(res);
}
export async function reportImage(req, res) {
  const row = await one("SELECT r.id, m.image FROM reports r JOIN messages m ON m.id = r.target_id WHERE r.id = ? AND r.target_type = 'message' AND m.image IS NOT NULL", [numberParam(req)]);
  if (!row) throw new AppError(404, 'This photo is no longer stored.');
  await audit(req, 'report.view_photo', 'report', row.id);
  await sendPrivate(res, row.image);
}
export async function decideReport(req, res) {
  const id = numberParam(req);
  const { status, note } = req.input;
  const report = await one('SELECT * FROM reports WHERE id = ?', [id]);
  if (!report) throw new AppError(404, 'This report no longer exists.');
  await transaction(async (conn) => {
    await query('UPDATE reports SET status = ?, admin_note = ?, handled_by = ? WHERE id = ?', [status, note || null, req.user.id, id], conn).catch((err) => {
      throw err.code === 'ER_DUP_ENTRY' ? new AppError(409, 'This student already has a newer open report about this.') : err;
    });
    await audit(req, `report.${status}`, 'report', id, note ? { note } : null, conn);
  });
  ok(res);
  if (report.status !== status && ['resolved', 'dismissed'].includes(status)) later(notify(report.reporter_id, { type: 'report', title: status === 'resolved' ? 'We acted on your report' : 'We checked your report', body: status === 'resolved' ? 'Thank you for telling us.' : 'We did not find a problem this time. You can still block the student.' }));
}

/* Verification */
export async function verifications(req, res) {
  const { status, page } = req.input;
  ok(res, await paged(`SELECT v.id, v.kind, v.status, v.document IS NOT NULL AS hasDocument, v.admin_note AS note, v.created_at AS createdAt, v.user_id AS userId, p.full_name AS name, p.date_of_birth AS dateOfBirth, p.course, p.academic_year AS academicYear, p.college_email AS collegeEmail, g.name AS college, l.public_id AS roomId, l.title AS room, h.full_name AS reviewedBy`,
    `FROM verification_requests v JOIN student_profiles p ON p.user_id = v.user_id LEFT JOIN colleges g ON g.id = p.college_id LEFT JOIN room_listings l ON l.id = v.listing_id LEFT JOIN student_profiles h ON h.user_id = v.reviewed_by`,
    status ? ['v.status = ?'] : [], status ? [status] : [], "v.status = 'pending' DESC, v.id DESC", page));
}
export async function document(req, res) {
  const row = await one('SELECT id, document FROM verification_requests WHERE id = ? AND document IS NOT NULL', [numberParam(req)]);
  if (!row) throw new AppError(404, 'This photo was deleted after the decision.');
  await audit(req, 'verification.view_document', 'verification', row.id);
  await sendPrivate(res, row.document);
}
export async function decideVerification(req, res) {
  const { status, note } = req.input;
  const v = await transaction(async (conn) => {
    const row = await one('SELECT v.*, l.public_id, l.title, l.status AS listing_status, l.deleted_at FROM verification_requests v LEFT JOIN room_listings l ON l.id = v.listing_id WHERE v.id = ? FOR UPDATE', [numberParam(req)], conn);
    if (row?.status !== 'pending') throw new AppError(409, 'This was already decided. Reload the list.');
    if (status === 'approved') {
      if (row.kind === 'listing') {
        if (row.deleted_at || row.listing_status === 'rejected') throw new AppError(409, 'This room was removed.');
        await query('UPDATE room_listings SET verified_at = NOW() WHERE id = ?', [row.listing_id], conn);
      } else await query('UPDATE student_profiles SET id_verified_at = NOW() WHERE user_id = ?', [row.user_id], conn);
    }
    await query('UPDATE verification_requests SET status = ?, admin_note = ?, document = NULL, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?', [status, note || null, req.user.id, row.id], conn);
    await audit(req, `verification.${status}`, 'verification', row.id, { kind: row.kind, ...(note && { note }) }, conn);
    return row;
  });
  await discardPrivate([v.document]);
  ok(res);
  const what = v.kind === 'listing' ? `Your room “${v.title}”` : 'Your student ID';
  later(notify(v.user_id, { type: 'verification', title: `${what} ${status === 'approved' ? 'is verified' : 'could not be verified'}`, body: note, link: '/verification' }));
}

/* Reviews */
export async function reviews(req, res) {
  const { status, page } = req.input;
  ok(res, await paged(`SELECT r.id, r.rating, r.body, r.status, r.admin_note AS note, r.created_at AS createdAt, r.author_id AS authorId, p.full_name AS author, l.title AS room, l.public_id AS roomId, r.subject_user_id AS subjectId, s.full_name AS subject, r.visit_request_id IS NOT NULL AS afterVisit`,
    'FROM reviews r JOIN student_profiles p ON p.user_id = r.author_id LEFT JOIN room_listings l ON l.id = r.listing_id LEFT JOIN student_profiles s ON s.user_id = r.subject_user_id', status ? ['r.status = ?'] : [], status ? [status] : [], "r.status = 'pending' DESC, r.id DESC", page));
}
export async function decideReview(req, res) {
  const id = numberParam(req);
  const { status, note } = req.input;
  const r = await one('SELECT r.*, l.user_id AS owner_id, l.title, l.public_id FROM reviews r LEFT JOIN room_listings l ON l.id = r.listing_id WHERE r.id = ?', [id]);
  if (!r) throw new AppError(404, 'This review no longer exists.');
  await transaction(async (conn) => {
    changed(await query('UPDATE reviews SET status = ?, admin_note = ? WHERE id = ? AND status <> ?', [status, note || null, id, status], conn));
    await audit(req, `review.${status}`, 'review', id, note ? { note } : null, conn);
  });
  ok(res);
  later(notify(r.author_id, { type: 'review', title: status === 'approved' ? 'Your review is published' : 'Your review was not published', body: note, link: '/reviews' }));
  if (status === 'approved') later(notify(r.owner_id ?? r.subject_user_id, { type: 'review', title: r.listing_id ? 'New review of your room' : 'New review about you', body: r.title ?? '', link: r.listing_id ? `/rooms/${r.public_id}` : `/students/${r.subject_user_id}` }));
}

/* Contact messages */
export async function contacts(req, res) {
  const { status, page } = req.input;
  ok(res, await paged('SELECT id, name, email, message, status, created_at AS createdAt', 'FROM contact_messages', status ? ['status = ?'] : [], status ? [status] : [], "status = 'new' DESC, id DESC", page));
}
export async function changeContact(req, res) {
  const id = numberParam(req);
  await query('UPDATE contact_messages SET status = ? WHERE id = ?', [req.input.status, id]);
  await audit(req, `contact.${req.input.status}`, 'contact', id);
  ok(res);
}
