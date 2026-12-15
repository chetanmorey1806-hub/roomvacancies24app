import { one, query } from '../config/db.js';
import { ok } from '../utils/respond.js';

const LIMIT = 20;
export async function list(req, res) {
  const { page } = req.input;
  const { total } = await one('SELECT COUNT(*) AS total FROM notifications WHERE user_id = ?', [req.user.id]);
  const rows = await query('SELECT id, type, title, body, link, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ? OFFSET ?', [req.user.id, LIMIT, (page - 1) * LIMIT]);
  const settings = await one('SELECT email_notifications FROM student_profiles WHERE user_id = ?', [req.user.id]);
  ok(res, { items: rows.map((n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, link: n.link, read: Boolean(n.read_at), createdAt: n.created_at })), page, pages: Math.ceil(total / LIMIT), emailNotifications: Boolean(settings.email_notifications) });
}
export async function summary(req, res) {
  const { notifications } = await one('SELECT COUNT(*) AS notifications FROM notifications WHERE user_id = ? AND read_at IS NULL', [req.user.id]);
  const { chats } = await one(`SELECT COUNT(DISTINCT m.conversation_id) AS chats FROM conversation_members m JOIN messages x ON x.conversation_id = m.conversation_id AND x.id > m.last_read_message_id AND x.sender_id <> m.user_id WHERE m.user_id = ?`, [req.user.id]);
  ok(res, { notifications, chats });
}
export async function read(req, res) { await query('UPDATE notifications SET read_at = NOW() WHERE id = ? AND user_id = ? AND read_at IS NULL', [Number(req.params.id) || 0, req.user.id]); ok(res); }
export async function readAll(req, res) { await query('UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND read_at IS NULL', [req.user.id]); ok(res); }
export async function remove(req, res) { await query('DELETE FROM notifications WHERE id = ? AND user_id = ?', [Number(req.params.id) || 0, req.user.id]); ok(res); }
export async function settings(req, res) { await query('UPDATE student_profiles SET email_notifications = ? WHERE user_id = ?', [req.input.email, req.user.id]); ok(res); }
