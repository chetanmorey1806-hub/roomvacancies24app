import { query } from '../config/db.js';
import { notify } from './notify.js';

const TODAY = 'DATE(NOW() + INTERVAL 330 MINUTE)'; // the date in India
const rupees = (n) => `₹${n.toLocaleString('en-IN')}`;

// Each row is claimed by an UPDATE before its notification is sent, so a reminder goes out once.
export async function sendReminders() {
  const due = await query(`SELECT s.expense_id, s.user_id, s.share, e.title, e.due_on, e.due_on < ${TODAY} AS late, p.full_name AS payee FROM expense_participants s JOIN expenses e ON e.id = s.expense_id JOIN users u ON u.id = s.user_id JOIN student_profiles p ON p.user_id = e.paid_by
    WHERE s.paid_at IS NULL AND s.reminded_at IS NULL AND e.deleted_at IS NULL AND e.due_on <= ${TODAY} + INTERVAL 1 DAY AND s.user_id <> e.paid_by AND u.status = 'active' LIMIT 500`);
  for (const d of due) {
    const { affectedRows } = await query('UPDATE expense_participants SET reminded_at = NOW() WHERE expense_id = ? AND user_id = ? AND reminded_at IS NULL AND paid_at IS NULL', [d.expense_id, d.user_id]);
    if (affectedRows) await notify(d.user_id, { type: 'expense', title: `${d.title}: ${rupees(d.share)} ${d.late ? 'was due' : 'is due'} on ${new Date(d.due_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`, body: `Pay ${d.payee}`, link: '/expenses' });
  }
  const ending = await query(`SELECT l.id, l.public_id, l.title, l.user_id FROM room_listings l JOIN users u ON u.id = l.user_id WHERE l.status IN ('active', 'paused') AND l.deleted_at IS NULL AND l.expiry_notice_at IS NULL AND l.expires_at <= ${TODAY} + INTERVAL 1 DAY AND u.status = 'active' LIMIT 500`);
  for (const l of ending) {
    const { affectedRows } = await query('UPDATE room_listings SET expiry_notice_at = NOW() WHERE id = ? AND expiry_notice_at IS NULL', [l.id]);
    if (affectedRows) await notify(l.user_id, { type: 'listing_expiry', title: 'Your room stops showing after its end date', body: `${l.title}. Change the date if the bed is still free.`, link: `/rooms/${l.public_id}/edit` });
  }
  return due.length + ending.length;
}

export function startReminders() {
  const run = () => sendReminders().catch((err) => console.error('Reminders failed:', err.message));
  run();
  const timer = setInterval(run, 30 * 60_000);
  timer.unref();
  return () => clearInterval(timer);
}
