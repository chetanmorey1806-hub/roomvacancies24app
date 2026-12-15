import { one, query, transaction } from '../../config/db.js';
import { audit } from '../../services/audit.js';
import { notifyEveryone } from '../../services/notify.js';
import { AppError } from '../../utils/errors.js';
import { ok } from '../../utils/respond.js';
import { like, numberParam, paged } from './shared.js';

/* Cities, areas, colleges and room types. Names typed by students wait here with curated = false. */
const KINDS = {
  cities: {
    select: 'SELECT t.id, t.name, t.state, t.lat, t.lng, t.is_curated AS curated, (SELECT COUNT(*) FROM room_listings l WHERE l.city_id = t.id) + (SELECT COUNT(*) FROM student_profiles p WHERE p.city_id = t.id) AS uses', from: 'FROM cities t',
    row: (i) => ({ name: i.name, state: i.state ?? 'Maharashtra', lat: i.lng == null ? null : i.lat, lng: i.lat == null ? null : i.lng, is_curated: true }),
  },
  areas: {
    select: 'SELECT t.id, t.name, t.city_id AS cityId, c.name AS city, t.is_curated AS curated, (SELECT COUNT(*) FROM room_listings l WHERE l.area_id = t.id) AS uses', from: 'FROM areas t JOIN cities c ON c.id = t.city_id',
    row: (i) => { if (!i.cityId) throw new AppError(400, 'Choose a city.', { field: 'cityId' }); return { name: i.name, city_id: i.cityId, is_curated: true }; },
  },
  colleges: {
    select: 'SELECT t.id, t.name, t.city_id AS cityId, c.name AS city, t.email_domain AS emailDomain, t.is_curated AS curated, (SELECT COUNT(*) FROM student_profiles p WHERE p.college_id = t.id) + (SELECT COUNT(*) FROM room_listings l WHERE l.college_id = t.id) AS uses', from: 'FROM colleges t LEFT JOIN cities c ON c.id = t.city_id',
    row: (i) => ({ name: i.name, city_id: i.cityId, email_domain: i.emailDomain, is_curated: true }),
  },
  categories: {
    table: 'room_categories', select: 'SELECT t.id, t.name, t.sort_order AS sortOrder, t.is_active AS isActive, 1 AS curated, (SELECT COUNT(*) FROM room_listings l WHERE l.category_id = t.id) AS uses', from: 'FROM room_categories t', order: 't.sort_order, t.id',
    row: (i) => ({ name: i.name.slice(0, 40), sort_order: i.sortOrder ?? 0, is_active: i.isActive ?? true }),
  },
};
const tableOf = (kind) => KINDS[kind].table ?? kind;
function kindOf(req) {
  if (!Object.hasOwn(KINDS, req.params.kind)) throw new AppError(404, 'Not found.');
  return req.params.kind;
}
const duplicate = (err) => { throw err.code === 'ER_DUP_ENTRY' ? new AppError(409, 'That name is already in the list. Use Merge to join the two.', { field: 'name' }) : err.code === 'ER_NO_REFERENCED_ROW_2' ? new AppError(400, 'Choose a city from the list.', { field: 'cityId' }) : err; };

export async function places(req, res) {
  const kind = kindOf(req);
  const { q, cityId, review, page } = req.input;
  const where = [];
  const args = [];
  if (q) { where.push('t.name LIKE ?'); args.push(like(q)); }
  if (cityId && kind !== 'cities' && kind !== 'categories') { where.push('t.city_id = ?'); args.push(cityId); }
  if (review && kind !== 'categories') where.push('NOT t.is_curated');
  ok(res, await paged(KINDS[kind].select, KINDS[kind].from, where, args, KINDS[kind].order ?? 't.is_curated, t.name', page, 30));
}
export async function addPlace(req, res) {
  const kind = kindOf(req);
  const row = KINDS[kind].row(req.input);
  if (kind === 'categories') row.slug = row.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20).replace(/^-|-$/g, '');
  if (row.slug === '') throw new AppError(400, 'Use English letters or numbers in the name.', { field: 'name' });
  const { insertId } = await query('INSERT INTO ?? SET ?', [tableOf(kind), row]).catch(duplicate);
  await audit(req, 'list.add', kind, insertId, { name: row.name });
  ok(res, {}, 201);
}
export async function changePlace(req, res) {
  const kind = kindOf(req);
  const id = numberParam(req);
  const row = KINDS[kind].row(req.input);
  await query('UPDATE ?? SET ? WHERE id = ?', [tableOf(kind), row, id]).catch(duplicate);
  await audit(req, 'list.change', kind, id, { name: row.name });
  ok(res);
}
export async function removePlace(req, res) {
  const kind = kindOf(req);
  const id = numberParam(req);
  const item = await one(`${KINDS[kind].select} ${KINDS[kind].from} WHERE t.id = ?`, [id]);
  if (!item) throw new AppError(404, 'This no longer exists.');
  if (item.uses > 0 || (kind === 'cities' && await one('SELECT id FROM areas WHERE city_id = ? LIMIT 1', [id]))) throw new AppError(409, kind === 'categories' ? 'Rooms use this type. Turn it off instead.' : 'This is in use. Merge it into another one instead.');
  await query('DELETE FROM ?? WHERE id = ?', [tableOf(kind), id]);
  await audit(req, 'list.delete', kind, id, { name: item.name });
  ok(res);
}

// Joins a misspelt entry into the correct one and moves everything that used it.
const MOVES = { cities: ['colleges', 'student_profiles', 'room_listings', 'roommate_preferences'], areas: ['room_listings'], colleges: ['student_profiles', 'room_listings'] };
const COLUMN = { cities: 'city_id', areas: 'area_id', colleges: 'college_id' };
export async function mergePlaces(req, res) {
  const kind = kindOf(req);
  const id = numberParam(req);
  const { into } = req.input;
  if (!MOVES[kind]) throw new AppError(400, 'Room types cannot be merged.');
  if (into === id) throw new AppError(400, 'Choose a different one.', { field: 'into' });
  await transaction(async (conn) => {
    const rows = await query('SELECT * FROM ?? WHERE id IN (?) FOR UPDATE', [kind, [id, into]], conn);
    if (rows.length !== 2) throw new AppError(404, 'This no longer exists.');
    if (kind === 'areas' && rows[0].city_id !== rows[1].city_id) throw new AppError(400, 'Both areas must be in the same city.', { field: 'into' });
    if (kind === 'cities') {
      await query('UPDATE room_listings l JOIN areas o ON o.id = l.area_id JOIN areas n ON n.name = o.name AND n.city_id = ? SET l.area_id = n.id WHERE o.city_id = ?', [into, id], conn);
      await query('UPDATE IGNORE areas SET city_id = ? WHERE city_id = ?', [into, id], conn); // areas that exist in both stay behind and go with the old city
    }
    for (const table of MOVES[kind]) await query('UPDATE ?? SET ?? = ? WHERE ?? = ?', [table, COLUMN[kind], into, COLUMN[kind], id], conn);
    await query('DELETE FROM ?? WHERE id = ?', [kind, id], conn);
    await audit(req, 'list.merge', kind, into, { from: rows.find((r) => r.id === id).name, into: rows.find((r) => r.id === into).name }, conn);
  });
  ok(res);
}

/* Common questions */
export const faq = async (req, res) => ok(res, { items: await query('SELECT id, question, answer, sort_order AS sortOrder, is_active AS isActive FROM faq ORDER BY sort_order, id') });
const faqRow = (i) => ({ question: i.question, answer: i.answer, sort_order: i.sortOrder, is_active: i.isActive });
export async function addFaq(req, res) { const { insertId } = await query('INSERT INTO faq SET ?', [faqRow(req.input)]); await audit(req, 'faq.add', 'faq', insertId); ok(res, {}, 201); }
export async function changeFaq(req, res) { const id = numberParam(req); await query('UPDATE faq SET ? WHERE id = ?', [faqRow(req.input), id]); await audit(req, 'faq.change', 'faq', id); ok(res); }
export async function removeFaq(req, res) { const id = numberParam(req); await query('DELETE FROM faq WHERE id = ?', [id]); await audit(req, 'faq.delete', 'faq', id); ok(res); }

/* Announcements: a draft is sent once, to every active student. */
export const announcements = async (req, res) => ok(res, await paged('SELECT n.id, n.title, n.body, n.status, n.published_at AS publishedAt, p.full_name AS author', 'FROM admin_announcements n LEFT JOIN student_profiles p ON p.user_id = n.admin_id', [], [], 'n.id DESC', req.input.page));
export async function addAnnouncement(req, res) { const { insertId } = await query('INSERT INTO admin_announcements SET ?', [{ ...req.input, admin_id: req.user.id }]); await audit(req, 'announcement.add', 'announcement', insertId); ok(res, {}, 201); }
export async function removeAnnouncement(req, res) {
  const id = numberParam(req);
  const { affectedRows } = await query("DELETE FROM admin_announcements WHERE id = ? AND status = 'draft'", [id]);
  if (!affectedRows) throw new AppError(409, 'A sent announcement stays in the list.');
  await audit(req, 'announcement.delete', 'announcement', id);
  ok(res);
}
export async function publishAnnouncement(req, res) {
  const id = numberParam(req);
  await transaction(async (conn) => {
    const { affectedRows } = await query("UPDATE admin_announcements SET status = 'published', published_at = NOW() WHERE id = ? AND status = 'draft'", [id], conn);
    if (!affectedRows) throw new AppError(409, 'This was already sent.');
    const item = await one('SELECT title, body FROM admin_announcements WHERE id = ?', [id], conn);
    await notifyEveryone({ type: 'announcement', ...item }, conn);
    await audit(req, 'announcement.publish', 'announcement', id, { title: item.title }, conn);
  });
  ok(res);
}
