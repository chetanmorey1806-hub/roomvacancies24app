import bcrypt from 'bcrypt';
import { one, query, transaction } from '../config/db.js';
import { discard, discardPrivate, inspect, store } from '../middleware/upload.js';
import * as users from '../models/users.js';
import { endAllSessions, endSession, startSession } from '../services/sessions.js';
import { disconnectUser } from '../sockets/index.js';
import { AppError } from '../utils/errors.js';
import { ok } from '../utils/respond.js';
import { hashPassword } from './auth.controller.js';

async function checkPassword(userId, password, field) {
  const { password_hash: hash } = await one('SELECT password_hash FROM users WHERE id = ?', [userId]);
  if (!await bcrypt.compare(password, hash)) throw new AppError(400, 'That password is not correct.', { field });
}

export const getProfile = async (req, res) => ok(res, { user: await users.ownProfile(req.user.id) });

export async function updateProfile(req, res) {
  const { mobile, ...input } = req.input;
  await transaction(async (conn) => {
    if (mobile !== req.user.mobile) await query('UPDATE users SET mobile = ?, mobile_verified_at = NULL WHERE id = ?', [mobile, req.user.id], conn);
    const next = await users.profileColumns(conn, input);
    const old = await one('SELECT full_name, college_id FROM student_profiles WHERE user_id = ? FOR UPDATE', [req.user.id], conn);
    // A badge must not outlive what was checked: the college for the college email, the name and college for the ID.
    if (next.college_id !== old.college_id) Object.assign(next, { college_email: null, college_email_verified_at: null });
    if (next.college_id !== old.college_id || next.full_name !== old.full_name) next.id_verified_at = null;
    await query('UPDATE student_profiles SET ? WHERE user_id = ?', [next, req.user.id], conn);
  }).catch((err) => {
    throw err.code === 'ER_DUP_ENTRY' ? new AppError(409, 'This mobile number belongs to another account.', { field: 'mobile' }) : err;
  });
  await getProfile(req, res);
}

export async function updatePhoto(req, res) {
  if (!req.file) throw new AppError(400, 'Choose a photo.', { field: 'photo' });
  const files = inspect([req.file]);
  const { photo: old } = await one('SELECT photo FROM student_profiles WHERE user_id = ?', [req.user.id]);
  await store(files);
  await query('UPDATE student_profiles SET photo = ? WHERE user_id = ?', [files[0].name, req.user.id]);
  await discard([old]);
  await getProfile(req, res);
}

export async function changePassword(req, res) {
  await checkPassword(req.user.id, req.input.currentPassword, 'currentPassword');
  await query('UPDATE users SET password_hash = ? WHERE id = ?', [await hashPassword(req.input.password), req.user.id]);
  await endAllSessions(req.user.id); // signs out other devices
  disconnectUser(req.user.id);
  ok(res, { accessToken: await startSession(res, req.user.id) });
}

export async function deactivate(req, res) {
  await checkPassword(req.user.id, req.input.password, 'password');
  await query("UPDATE users SET status = 'deactivated' WHERE id = ?", [req.user.id]);
  await endAllSessions(req.user.id);
  disconnectUser(req.user.id);
  await endSession(req, res);
  ok(res);
}

// Removes personal data and photos. The bare user row stays so other students' records keep their links.
export async function eraseAccount(id) {
  const documents = await query('SELECT document AS image FROM verification_requests WHERE user_id = ? AND document IS NOT NULL', [id]);
  const chatPhotos = await query('SELECT image FROM messages WHERE sender_id = ? AND image IS NOT NULL', [id]);
  const media = await transaction(async (conn) => {
    const files = await users.mediaOf(id, conn);
    await query("UPDATE messages SET body = '', image = NULL, deleted_at = NOW() WHERE sender_id = ?", [id], conn);
    await query('DELETE FROM roommate_requests WHERE sender_id = ? OR receiver_id = ?', [id, id], conn);
    await query('DELETE FROM room_visit_requests WHERE student_id = ?', [id], conn);
    // Expenses shared with others stay in their history under the name "Deleted student".
    await query('DELETE e FROM expenses e WHERE e.created_by = ? AND NOT EXISTS (SELECT 1 FROM expense_participants s WHERE s.expense_id = e.id AND s.user_id <> ?)', [id, id], conn);
    await query('DELETE FROM community_posts WHERE author_id = ?', [id], conn);
    await query('DELETE FROM reviews WHERE author_id = ? OR subject_user_id = ?', [id, id], conn);
    await query('DELETE FROM room_listings WHERE user_id = ?', [id], conn);
    for (const table of ['saved_rooms', 'recent_views', 'roommate_preferences', 'otp_verifications', 'password_reset_tokens', 'notifications', 'verification_requests', 'favorite_lists', 'student_budgets', 'checklist_items']) await query('DELETE FROM ?? WHERE user_id = ?', [table, id], conn);
    await query('DELETE FROM student_profiles WHERE user_id = ?', [id], conn);
    await query("INSERT INTO student_profiles (user_id, full_name, show_profile) VALUES (?, 'Deleted student', FALSE)", [id], conn);
    await query("UPDATE users SET email = NULL, mobile = NULL, password_hash = '', status = 'deleted', suspended_reason = NULL, deleted_at = NOW(), email_verified_at = NULL WHERE id = ?", [id], conn);
    await endAllSessions(id, conn);
    return files.map((f) => f.name);
  });
  await discard(media);
  await discardPrivate([...chatPhotos, ...documents].map((m) => m.image));
  disconnectUser(id);
}

export async function deleteAccount(req, res) {
  await checkPassword(req.user.id, req.input.password, 'password');
  await eraseAccount(req.user.id);
  await endSession(req, res);
  ok(res);
}

export async function getStudent(req, res) {
  const student = /^\d{1,9}$/.test(req.params.id) && await users.publicProfile(Number(req.params.id), req.user.id);
  if (!student) throw new AppError(404, 'This profile is private or no longer exists.');
  ok(res, { student });
}
