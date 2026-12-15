import { one, query, transaction } from '../../config/db.js';
import { getSettings, saveSettings } from '../../models/settings.js';
import { audit } from '../../services/audit.js';
import { sendInvite } from '../../services/mail.js';
import { endAllSessions } from '../../services/sessions.js';
import { randomToken } from '../../utils/tokens.js';
import { AppError } from '../../utils/errors.js';
import { ok } from '../../utils/respond.js';
import { hashPassword, resetToken } from '../auth.controller.js';
import { numberParam, paged } from './shared.js';

const LIVE = "l.deleted_at IS NULL AND u.status = 'active'";
const OPEN = `l.status = 'active' AND (l.expires_at IS NULL OR l.expires_at >= DATE(NOW() + INTERVAL 330 MINUTE))`;

// Months follow the Indian calendar; the database stores UTC.
async function monthly(table, column, where) {
  const rows = await query(`SELECT DATE_FORMAT(${column} + INTERVAL 330 MINUTE, '%Y-%m') AS month, COUNT(*) AS count FROM ${table}
    WHERE ${column} >= DATE_FORMAT(NOW() + INTERVAL 330 MINUTE, '%Y-%m-01') - INTERVAL 11 MONTH - INTERVAL 330 MINUTE AND ${where} GROUP BY month`);
  const found = new Map(rows.map((r) => [r.month, r.count]));
  const now = new Date(Date.now() + 330 * 60_000);
  return Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1)).toISOString().slice(0, 7)).map((month) => ({ month, count: found.get(month) ?? 0 }));
}

export async function dashboard(req, res) {
  const [students, rooms, other, registrations, vacancies, cities] = await Promise.all([
    one(`SELECT COUNT(*) AS total, COALESCE(SUM(u.email_verified_at IS NOT NULL), 0) AS emailVerified, COALESCE(SUM(p.id_verified_at IS NOT NULL), 0) AS idVerified, COALESCE(SUM(u.status = 'suspended'), 0) AS suspended
      FROM users u JOIN student_profiles p ON p.user_id = u.id WHERE u.role = 'student' AND u.status <> 'deleted'`),
    one(`SELECT COALESCE(SUM(l.status <> 'draft'), 0) AS total, COALESCE(SUM(${OPEN}), 0) AS active, COALESCE(SUM(l.status = 'filled'), 0) AS filled, COALESCE(SUM(l.status = 'pending'), 0) AS pending FROM room_listings l JOIN users u ON u.id = l.user_id WHERE ${LIVE}`),
    one(`SELECT (SELECT COUNT(*) FROM roommate_requests) AS roommateRequests, (SELECT COUNT(*) FROM room_visit_requests) AS visitRequests,
      (SELECT COUNT(*) FROM reports WHERE active_key = 1) AS openReports, (SELECT COUNT(DISTINCT target_id) FROM reports WHERE active_key = 1 AND target_type = 'listing') AS reportedRooms,
      (SELECT COUNT(*) FROM verification_requests WHERE status = 'pending') AS verifications, (SELECT COUNT(*) FROM reviews WHERE status = 'pending') AS reviews, (SELECT COUNT(*) FROM contact_messages WHERE status = 'new') AS messages`),
    monthly('users', 'created_at', "role = 'student'"),
    monthly('room_listings', 'published_at', '1'),
    query(`SELECT c.name, COUNT(*) AS rooms FROM room_listings l JOIN users u ON u.id = l.user_id JOIN cities c ON c.id = l.city_id WHERE ${LIVE} AND ${OPEN} GROUP BY c.id ORDER BY rooms DESC, c.name LIMIT 10`),
  ]);
  ok(res, { students, rooms, ...other, registrations, vacancies, cities });
}

export async function activity(req, res) {
  const { kind, page } = req.input;
  ok(res, kind === 'visits'
    ? await paged(`SELECT v.id, v.kind, v.status, v.visit_at AS visitAt, v.created_at AS createdAt, p.full_name AS fromName, v.student_id AS fromId, o.full_name AS toName, l.user_id AS toId, l.title, l.public_id AS listingId`,
      'FROM room_visit_requests v JOIN room_listings l ON l.id = v.listing_id JOIN student_profiles p ON p.user_id = v.student_id JOIN student_profiles o ON o.user_id = l.user_id', [], [], 'v.id DESC', page)
    : await paged('SELECT r.id, r.status, r.created_at AS createdAt, p.full_name AS fromName, r.sender_id AS fromId, o.full_name AS toName, r.receiver_id AS toId',
      'FROM roommate_requests r JOIN student_profiles p ON p.user_id = r.sender_id JOIN student_profiles o ON o.user_id = r.receiver_id', [], [], 'r.id DESC', page));
}

export async function auditLog(req, res) {
  ok(res, await paged('SELECT a.id, a.action, a.target_type AS targetType, a.target_id AS targetId, a.details, a.ip, a.created_at AS createdAt, p.full_name AS actor', 'FROM audit_logs a LEFT JOIN student_profiles p ON p.user_id = a.actor_id', [], [], 'a.id DESC', req.input.page, 30));
}

/* Settings */
export const settings = async (req, res) => ok(res, await getSettings());
export async function updateSettings(req, res) {
  await transaction(async (conn) => { await saveSettings(req.input, conn); await audit(req, 'settings.update', null, null, req.input, conn); });
  await settings(req, res);
}

/* Admins and moderators */
const TEAM = "SELECT u.id, u.email, u.role, u.status, u.last_login_at AS lastLoginAt, p.full_name AS name FROM users u JOIN student_profiles p ON p.user_id = u.id WHERE u.role <> 'student' AND u.status <> 'deleted'";
export const team = async (req, res) => ok(res, { items: await query(`${TEAM} ORDER BY u.role DESC, p.full_name`) });

export async function addMember(req, res) {
  const { fullName, email, role } = req.input;
  const hash = await hashPassword(randomToken()); // nobody knows it; the link in the email sets a real one
  const id = await transaction(async (conn) => {
    const { insertId } = await query('INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)', [email, hash, role], conn);
    await query('INSERT INTO student_profiles (user_id, full_name, show_profile) VALUES (?, ?, FALSE)', [insertId, fullName], conn);
    await audit(req, 'team.add', 'user', insertId, { email, role }, conn);
    return insertId;
  }).catch((err) => { throw err.code === 'ER_DUP_ENTRY' ? new AppError(409, 'This email already has an account. Use a different email for admin work.', { field: 'email' }) : err; });
  const emailed = await sendInvite(email, role, await resetToken(id)).then(() => true, (err) => { console.error('Invite email failed:', err.message); return false; });
  ok(res, { emailed }, 201);
}

export async function changeMember(req, res) {
  const id = numberParam(req);
  if (id === req.user.id) throw new AppError(400, 'You cannot change your own access. Ask another admin.');
  const { role, active } = req.input;
  await transaction(async (conn) => {
    const member = await one(`${TEAM} AND u.id = ? FOR UPDATE`, [id], conn);
    if (!member) throw new AppError(404, 'This person is not on the team.');
    await query('UPDATE users SET role = ?, status = ? WHERE id = ?', [role ?? member.role, active === undefined ? member.status : active ? 'active' : 'suspended', id], conn);
    if (active === false) await endAllSessions(id, conn);
    await audit(req, 'team.change', 'user', id, req.input, conn);
  });
  await team(req, res);
}

export async function updateName(req, res) {
  await query('UPDATE student_profiles SET full_name = ? WHERE user_id = ?', [req.input.fullName, req.user.id]);
  ok(res);
}
