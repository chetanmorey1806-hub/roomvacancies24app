import { one, query, transaction } from '../config/db.js';
import { notBlocked } from '../models/blocks.js';
import { notifyMany } from '../services/notify.js';
import { AppError } from '../utils/errors.js';
import { ok } from '../utils/respond.js';
import { sameTotal, splitEqually } from '../utils/split.js';

const rupees = (n) => `₹${n.toLocaleString('en-IN')}`;
const nameOf = async (id) => (await one('SELECT full_name FROM student_profiles WHERE user_id = ?', [id])).full_name;

// Only students who agreed to live together can add each other to an expense:
// an accepted roommate request, or a visitor selected as roommate by the student who posted the room.
const roommatesOf = (me, conn) => query(`SELECT u.id, p.full_name AS name, p.photo FROM users u JOIN student_profiles p ON p.user_id = u.id WHERE u.status = 'active' AND u.id IN (
    SELECT IF(sender_id = ?, receiver_id, sender_id) FROM roommate_requests WHERE status = 'accepted' AND ? IN (sender_id, receiver_id)
    UNION SELECT IF(l.user_id = ?, v.student_id, l.user_id) FROM room_visit_requests v JOIN room_listings l ON l.id = v.listing_id WHERE v.is_selected AND ? IN (v.student_id, l.user_id)
  ) AND ${notBlocked('u.id')} ORDER BY p.full_name`, [me, me, me, me, me, me], conn);

// What each person owes me (positive) or I owe them (negative), over every unpaid share.
const balances = (me) => query(`SELECT t.id, p.full_name AS name, p.photo, SUM(t.amount) AS amount FROM (
    SELECT s.user_id AS id, s.share AS amount FROM expense_participants s JOIN expenses e ON e.id = s.expense_id WHERE e.deleted_at IS NULL AND s.paid_at IS NULL AND e.paid_by = ? AND s.user_id <> ?
    UNION ALL SELECT e.paid_by, -s.share FROM expense_participants s JOIN expenses e ON e.id = s.expense_id WHERE e.deleted_at IS NULL AND s.paid_at IS NULL AND s.user_id = ? AND e.paid_by <> ?
  ) t JOIN student_profiles p ON p.user_id = t.id GROUP BY t.id, p.full_name, p.photo ORDER BY ABS(SUM(t.amount)) DESC`, [me, me, me, me]);

const MINE = '(e.created_by = ? OR e.paid_by = ? OR EXISTS (SELECT 1 FROM expense_participants x WHERE x.expense_id = e.id AND x.user_id = ?))';
export async function list(req, res) {
  const me = req.user.id;
  const { month } = req.input;
  const rows = await query(`SELECT e.*, p.full_name AS payer FROM expenses e JOIN student_profiles p ON p.user_id = e.paid_by WHERE e.deleted_at IS NULL AND ${MINE} ${month ? 'AND e.spent_on >= ? AND e.spent_on < ? + INTERVAL 1 MONTH' : ''} ORDER BY e.spent_on DESC, e.id DESC LIMIT 1000`,
    [me, me, me, ...(month ? [`${month}-01`, `${month}-01`] : [])]);
  const shares = rows.length ? await query('SELECT s.expense_id, s.user_id AS id, s.share, s.paid_at IS NOT NULL AS paid, p.full_name AS name FROM expense_participants s JOIN student_profiles p ON p.user_id = s.user_id WHERE s.expense_id IN (?) ORDER BY p.full_name', [rows.map((r) => r.id)]) : [];
  const items = rows.map((e) => ({
    id: e.id, title: e.title, category: e.category, amount: e.amount, spentOn: e.spent_on, dueOn: e.due_on, paidBy: { id: e.paid_by, name: e.payer }, mine: e.created_by === me,
    shares: shares.filter((s) => s.expense_id === e.id).map((s) => ({ id: s.id, name: s.name, share: s.share, paid: Boolean(s.paid) })),
  }));
  const byCategory = {};
  let myShare = 0;
  for (const e of items) { const s = e.shares.find((x) => x.id === me)?.share ?? 0; myShare += s; if (s) byCategory[e.category] = (byCategory[e.category] ?? 0) + s; }
  const round = (n) => Math.round(n * 100) / 100;
  ok(res, {
    items, balances: await balances(me), roommates: await roommatesOf(me),
    due: await query(`SELECT e.id, e.title, e.due_on AS dueOn, s.share, p.full_name AS payTo FROM expense_participants s JOIN expenses e ON e.id = s.expense_id JOIN student_profiles p ON p.user_id = e.paid_by
      WHERE s.user_id = ? AND e.paid_by <> ? AND s.paid_at IS NULL AND e.deleted_at IS NULL AND e.due_on IS NOT NULL ORDER BY e.due_on LIMIT 50`, [me, me]),
    summary: { total: round(items.reduce((sum, e) => sum + e.amount, 0)), myShare: round(myShare), iPaid: round(items.filter((e) => e.paidBy.id === me).reduce((sum, e) => sum + e.amount, 0)), byCategory: Object.entries(byCategory).map(([category, amount]) => ({ category, amount: round(amount) })).sort((a, b) => b.amount - a.amount) },
  });
}

async function write(req, existing, conn) {
  const me = req.user.id;
  const i = req.input;
  // Someone already in this expense may stay in it even if the roommate connection has ended.
  const before = existing ? await query('SELECT user_id, share, paid_at FROM expense_participants WHERE expense_id = ? FOR UPDATE', [existing.id], conn) : [];
  const allowed = new Set([me, ...(await roommatesOf(me, conn)).map((r) => r.id), ...before.map((b) => b.user_id), ...(existing ? [existing.paid_by] : [])]);
  const people = i.participants.map((p) => p.userId);
  if (new Set(people).size !== people.length) throw new AppError(400, 'A person was added twice.', { field: 'participants' });
  if (![...people, i.paidBy].every((id) => allowed.has(id))) throw new AppError(403, 'You can add only yourself and your connected roommates.', { field: 'participants' });
  if (!people.includes(me) && i.paidBy !== me) throw new AppError(400, 'Include yourself in the expense.', { field: 'participants' });
  const shares = i.split === 'equal' ? splitEqually(i.amount, people.length) : i.participants.map((p) => p.share ?? 0);
  if (!sameTotal(i.amount, shares)) throw new AppError(400, `The shares must add up to ${rupees(i.amount)}.`, { field: 'participants' });
  const row = { paid_by: i.paidBy, category: i.category, title: i.title, amount: i.amount, spent_on: i.spentOn, due_on: i.dueOn };
  let id = existing?.id;
  if (existing) await query('UPDATE expenses SET ? WHERE id = ?', [row, id], conn);
  else ({ insertId: id } = await query('INSERT INTO expenses SET ?', [{ ...row, created_by: me }], conn));
  await query('DELETE FROM expense_participants WHERE expense_id = ?', [id], conn);
  // A share stays paid only while the amount and the person who is owed stay the same.
  const paid = (userId, share) => (userId === i.paidBy ? new Date() : (existing?.paid_by === i.paidBy && before.find((b) => b.user_id === userId && b.share === share)?.paid_at) || null);
  await query('INSERT INTO expense_participants (expense_id, user_id, share, paid_at) VALUES ?', [people.map((userId, n) => [id, userId, shares[n], paid(userId, shares[n])])], conn);
  return { people, shares };
}

const visible = async (req, conn) => {
  const e = /^\d{1,9}$/.test(req.params.id) && await one(`SELECT e.* FROM expenses e WHERE e.id = ? AND e.deleted_at IS NULL AND ${MINE}${conn ? ' FOR UPDATE' : ''}`, [req.params.id, req.user.id, req.user.id, req.user.id], conn);
  if (!e) throw new AppError(404, 'This expense no longer exists.');
  return e;
};
const own = async (req, conn) => {
  const e = await visible(req, conn);
  if (e.created_by !== req.user.id) throw new AppError(403, 'Only the student who added this expense can change it.');
  return e;
};

export async function create(req, res) {
  const { people } = await transaction((conn) => write(req, null, conn));
  ok(res, {}, 201);
  const i = req.input;
  await notifyMany([...new Set([...people, i.paidBy])].filter((id) => id !== req.user.id), { type: 'expense', title: `${await nameOf(req.user.id)} added ${i.title}`, body: `Total ${rupees(i.amount)}`, link: '/expenses' });
}
export async function update(req, res) {
  const { people } = await transaction(async (conn) => write(req, await own(req, conn), conn));
  ok(res);
  await notifyMany(people.filter((id) => id !== req.user.id), { type: 'expense', title: `${await nameOf(req.user.id)} changed ${req.input.title}`, body: `Total ${rupees(req.input.amount)}`, link: '/expenses' });
}
export async function remove(req, res) {
  const e = await own(req);
  await query('UPDATE expenses SET deleted_at = NOW() WHERE id = ?', [e.id]);
  ok(res);
}

// The person who owes and the person who is owed can both record a payment. Nobody else can.
export async function setPaid(req, res) {
  const e = await visible(req);
  const { userId, paid } = req.input;
  if (userId === e.paid_by || ![userId, e.paid_by].includes(req.user.id)) throw new AppError(403, 'Only the two students concerned can change this.');
  const { affectedRows } = await query('UPDATE expense_participants SET paid_at = ? WHERE expense_id = ? AND user_id = ?', [paid ? new Date() : null, e.id, userId]);
  if (!affectedRows) throw new AppError(404, 'This expense no longer exists.');
  ok(res);
  const share = await one('SELECT share FROM expense_participants WHERE expense_id = ? AND user_id = ?', [e.id, userId]);
  if (share) await notifyMany([req.user.id === userId ? e.paid_by : userId], { type: 'expense', title: `${await nameOf(req.user.id)} marked ${rupees(share.share)} as ${paid ? 'paid' : 'not paid'}`, body: e.title, link: '/expenses' });
}
// Marks every open share between two students as paid, in both directions.
export async function settle(req, res) {
  const [me, other] = [req.user.id, req.input.userId];
  const { affectedRows } = await query(`UPDATE expense_participants s JOIN expenses e ON e.id = s.expense_id SET s.paid_at = NOW() WHERE e.deleted_at IS NULL AND s.paid_at IS NULL AND ((s.user_id = ? AND e.paid_by = ?) OR (s.user_id = ? AND e.paid_by = ?))`, [me, other, other, me]);
  if (!affectedRows) throw new AppError(409, 'Nothing is open between you.');
  ok(res);
  await notifyMany([other], { type: 'expense', title: `${await nameOf(me)} marked everything between you as settled`, link: '/expenses' });
}
