import { one, query } from '../config/db.js';
import { emitTo, emitToAll } from '../sockets/index.js';
import { sendNotification } from './mail.js';

// Tells a student about something: in the app, live if they are online, and by email if they allow it.
// groupKey stops repeats: nothing is added while an unread notification with the same key exists.
// Never throws, because a failed notification must not undo the action that caused it.
export async function notify(userId, { type, title, body = '', link = null, groupKey = null, email = true }) {
  try {
    if (groupKey && await one('SELECT id FROM notifications WHERE user_id = ? AND group_key = ? AND read_at IS NULL LIMIT 1', [userId, groupKey])) return;
    await query('INSERT INTO notifications (user_id, type, title, body, link, group_key) VALUES (?, ?, ?, ?, ?, ?)', [userId, type, title.slice(0, 150), body.slice(0, 500), link, groupKey]);
    emitTo(userId, 'notification', { title });
    if (!email) return;
    const user = await one("SELECT u.email FROM users u JOIN student_profiles p ON p.user_id = u.id WHERE u.id = ? AND u.status = 'active' AND u.email_verified_at IS NOT NULL AND p.email_notifications", [userId]);
    if (user) await sendNotification(user.email, title, body, link);
  } catch (err) {
    console.error('Notification failed:', err.message);
  }
}
export const notifyMany = async (userIds, message) => { for (const id of userIds) await notify(id, message); };

// For announcements. In the app only.
export async function notifyEveryone({ type, title, body }, conn) {
  await query("INSERT INTO notifications (user_id, type, title, body) SELECT id, ?, ?, ? FROM users WHERE role = 'student' AND status = 'active'", [type, title, body], conn);
  emitToAll('notification', { title });
}
