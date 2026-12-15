import { one, query, transaction } from '../config/db.js';
import { notBlocked } from '../models/blocks.js';
import * as listings from '../models/listings.js';
import { cityId } from '../models/reference.js';
import { notify } from '../services/notify.js';
import { AppError } from '../utils/errors.js';
import { ok } from '../utils/respond.js';

const idOf = (req) => (/^\d{1,9}$/.test(req.params.id) ? Number(req.params.id) : 0);

/* Favorite lists */
const listsOf = (me) => query('SELECT f.id, f.name, COUNT(s.listing_id) AS rooms FROM favorite_lists f LEFT JOIN saved_rooms s ON s.list_id = f.id WHERE f.user_id = ? GROUP BY f.id ORDER BY f.name', [me]);
export const lists = async (req, res) => ok(res, { items: await listsOf(req.user.id) });
const sameName = (err) => { throw err.code === 'ER_DUP_ENTRY' ? new AppError(409, 'You already have a list with this name.', { field: 'name' }) : err; };
export async function addList(req, res) {
  if ((await listsOf(req.user.id)).length >= 20) throw new AppError(400, 'You can have up to 20 lists.');
  const { insertId } = await query('INSERT INTO favorite_lists (user_id, name) VALUES (?, ?)', [req.user.id, req.input.name]).catch(sameName);
  ok(res, { id: insertId }, 201);
}
export async function renameList(req, res) { await query('UPDATE favorite_lists SET name = ? WHERE id = ? AND user_id = ?', [req.input.name, idOf(req), req.user.id]).catch(sameName); ok(res); }
export async function removeList(req, res) { await query('DELETE FROM favorite_lists WHERE id = ? AND user_id = ?', [idOf(req), req.user.id]); ok(res); }
export async function moveRoom(req, res) {
  const { listId } = req.input;
  if (listId && !await one('SELECT id FROM favorite_lists WHERE id = ? AND user_id = ?', [listId, req.user.id])) throw new AppError(404, 'This list no longer exists.');
  const { affectedRows } = await query('UPDATE saved_rooms s JOIN room_listings l ON l.id = s.listing_id SET s.list_id = ? WHERE s.user_id = ? AND l.public_id = ?', [listId, req.user.id, req.params.id]);
  if (!affectedRows) throw new AppError(404, 'Save the room first.');
  ok(res);
}

/* Recently viewed and compare */
export const recent = async (req, res) => ok(res, { items: await listings.recentBy(req.user.id) });
export async function clearRecent(req, res) { await query('DELETE FROM recent_views WHERE user_id = ?', [req.user.id]); ok(res); }
export async function compare(req, res) {
  const rooms = await Promise.all(req.input.ids.map((id) => listings.detail(id, req.user)));
  ok(res, { items: rooms.filter(Boolean) });
}

/* Budget */
const BUDGET = { moneyIn: 'money_in', rent: 'rent', food: 'food', travel: 'travel', bills: 'bills', study: 'study', other: 'other' };
export async function budget(req, res) {
  const row = await one('SELECT * FROM student_budgets WHERE user_id = ?', [req.user.id]);
  ok(res, { budget: row && Object.fromEntries(Object.entries(BUDGET).map(([k, c]) => [k, row[c]])) });
}
export async function saveBudget(req, res) {
  const row = Object.fromEntries(Object.entries(BUDGET).map(([k, c]) => [c, req.input[k]]));
  await query('INSERT INTO student_budgets SET ? ON DUPLICATE KEY UPDATE ?', [{ user_id: req.user.id, ...row }, row]);
  ok(res);
}

/* Moving checklist. The starting items are copied once, then belong to the student. */
const START = ['Visit the room in daylight', 'Meet the roommates and the owner', 'Check water, electricity and phone signal', 'Agree on rent, deposit and what they cover', 'Read and sign the rent agreement', 'Pay by UPI or bank and keep the receipt', 'Take photos of the room and any damage', 'Note the electricity meter reading', 'Complete police tenant verification', 'Get your keys', 'Tell your family the new address', 'Bring ID copies and passport photos'];
const itemsOf = (me) => query('SELECT id, body, is_done AS done FROM checklist_items WHERE user_id = ? ORDER BY id', [me]);
export const checklist = async (req, res) => ok(res, { items: await itemsOf(req.user.id) });
export async function startChecklist(req, res) {
  await transaction(async (conn) => {
    await one('SELECT id FROM users WHERE id = ? FOR UPDATE', [req.user.id], conn);
    if (!await one('SELECT id FROM checklist_items WHERE user_id = ? LIMIT 1', [req.user.id], conn)) await query('INSERT INTO checklist_items (user_id, body) VALUES ?', [START.map((t) => [req.user.id, t])], conn);
  });
  await checklist(req, res);
}
export async function addItem(req, res) {
  if ((await itemsOf(req.user.id)).length >= 100) throw new AppError(400, 'The list is full. Delete something first.');
  await query('INSERT INTO checklist_items (user_id, body) VALUES (?, ?)', [req.user.id, req.input.body]);
  await checklist(req, res);
}
export async function tickItem(req, res) { await query('UPDATE checklist_items SET is_done = ? WHERE id = ? AND user_id = ?', [req.input.done, idOf(req), req.user.id]); ok(res); }
export async function removeItem(req, res) { await query('DELETE FROM checklist_items WHERE id = ? AND user_id = ?', [idOf(req), req.user.id]); ok(res); }

/* Community: questions and answers between students */
const POST = `SELECT c.id, c.body, c.created_at AS createdAt, c.author_id, p.full_name, p.photo, p.show_profile, i.name AS city, (SELECT COUNT(*) FROM community_posts r JOIN users ru ON ru.id = r.author_id WHERE r.parent_id = c.id AND r.deleted_at IS NULL AND ru.status = 'active') AS replies
  FROM community_posts c JOIN users u ON u.id = c.author_id JOIN student_profiles p ON p.user_id = u.id LEFT JOIN cities i ON i.id = c.city_id WHERE c.deleted_at IS NULL AND u.status = 'active' AND ${notBlocked('c.author_id')}`;
const presentPost = (r, me) => ({ id: r.id, body: r.body, createdAt: r.createdAt, city: r.city, replies: r.replies, mine: r.author_id === me, author: { id: r.show_profile || r.author_id === me ? r.author_id : null, name: r.full_name, photo: r.photo } });
const PAGE = 20;
export async function posts(req, res) {
  const me = req.user.id;
  const { city, page } = req.input;
  const rows = await query(`${POST} AND c.parent_id IS NULL ${city ? 'AND i.name = ?' : ''} ORDER BY c.id DESC LIMIT ? OFFSET ?`, [me, me, ...(city ? [city] : []), PAGE + 1, (page - 1) * PAGE]);
  ok(res, { items: rows.slice(0, PAGE).map((r) => presentPost(r, me)), page, more: rows.length > PAGE });
}
const findPost = async (id, me) => {
  const row = await one(`${POST} AND c.parent_id IS NULL AND c.id = ?`, [me, me, id]);
  if (!row) throw new AppError(404, 'This post no longer exists.');
  return row;
};
export async function post(req, res) {
  const me = req.user.id;
  const row = await findPost(idOf(req), me);
  ok(res, { post: presentPost(row, me), replies: (await query(`${POST} AND c.parent_id = ? ORDER BY c.id LIMIT 300`, [me, me, row.id])).map((r) => presentPost(r, me)) });
}
export async function addPost(req, res) {
  const { insertId } = await query('INSERT INTO community_posts (author_id, city_id, body) VALUES (?, ?, ?)', [req.user.id, await cityId(undefined, req.input.city), req.input.body]);
  ok(res, { id: insertId }, 201);
}
export async function reply(req, res) {
  const row = await findPost(idOf(req), req.user.id);
  await query('INSERT INTO community_posts (author_id, parent_id, body) VALUES (?, ?, ?)', [req.user.id, row.id, req.input.body]);
  ok(res, {}, 201);
  if (row.author_id !== req.user.id) await notify(row.author_id, { type: 'community', title: 'New answer to your post', body: row.body.slice(0, 100), link: `/community/${row.id}`, groupKey: `post:${row.id}`, email: false });
}
export async function removePost(req, res) {
  const { affectedRows } = await query('UPDATE community_posts SET deleted_at = NOW() WHERE id = ? AND author_id = ? AND deleted_at IS NULL', [idOf(req), req.user.id]);
  if (!affectedRows) throw new AppError(404, 'This post no longer exists.');
  ok(res);
}
