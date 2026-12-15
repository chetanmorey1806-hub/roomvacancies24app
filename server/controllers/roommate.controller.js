import { one, query, transaction } from '../config/db.js';
import { blockBetween, notBlocked } from '../models/blocks.js';
import { cityId } from '../models/reference.js';
import { compare } from '../services/matching.js';
import { notify } from '../services/notify.js';
import { AppError } from '../utils/errors.js';
import { ok } from '../utils/respond.js';

const ROW = `SELECT u.id, p.full_name, p.photo, p.gender, p.course, p.academic_year, p.about, p.college_id, g.name AS college, u.email_verified_at,
  r.city_id, c.name AS city, r.area, r.monthly_budget, r.room_type, k.name AS room_type_name, r.gender_preference, r.food, r.smoking, r.sleep_schedule, r.cleanliness, r.study_schedule, r.hobbies, r.move_in_date, r.is_active
  FROM roommate_preferences r JOIN users u ON u.id = r.user_id JOIN student_profiles p ON p.user_id = u.id
  LEFT JOIN cities c ON c.id = r.city_id LEFT JOIN colleges g ON g.id = p.college_id LEFT JOIN room_categories k ON k.slug = r.room_type`;

const answers = (r) => ({
  budget: r.monthly_budget, area: r.area, food: r.food, smoking: r.smoking, sleep: r.sleep_schedule, cleanliness: r.cleanliness, college: r.college_id, course: r.course,
  study: r.study_schedule, roomType: r.room_type, moveIn: r.move_in_date, hobbies: r.hobbies,
});
const presentPreferences = (r) => r && {
  city: r.city, area: r.area, monthlyBudget: r.monthly_budget, roomType: r.room_type, genderPreference: r.gender_preference, food: r.food, smoking: r.smoking, sleepSchedule: r.sleep_schedule,
  cleanliness: r.cleanliness, studySchedule: r.study_schedule, hobbies: r.hobbies, moveInDate: r.move_in_date, isActive: Boolean(r.is_active),
};
const own = (userId) => one(`${ROW} WHERE u.id = ?`, [userId]);

export const getPreferences = async (req, res) => ok(res, { preferences: presentPreferences(await own(req.user.id)) });

export async function savePreferences(req, res) {
  const i = req.input;
  const row = {
    city_id: await cityId(undefined, i.city), area: i.area, monthly_budget: i.monthlyBudget, room_type: i.roomType, gender_preference: i.genderPreference, food: i.food, smoking: i.smoking,
    sleep_schedule: i.sleepSchedule, cleanliness: i.cleanliness, study_schedule: i.studySchedule, hobbies: i.hobbies, move_in_date: i.moveInDate, is_active: i.isActive,
  };
  await query('INSERT INTO roommate_preferences SET ? ON DUPLICATE KEY UPDATE ?', [{ user_id: req.user.id, ...row }, row]);
  await getPreferences(req, res);
}

// Same city, and each student's gender preference accepts the other. Everything else only changes the score.
export async function recommendations(req, res) {
  const me = await own(req.user.id);
  if (!me) return ok(res, { items: [], total: 0, pages: 0, needsPreferences: true });
  const id = req.user.id;
  const rows = await query(`${ROW} WHERE r.is_active AND u.status = 'active' AND p.show_profile AND u.id <> ? AND r.city_id = ?
    AND (r.gender_preference = 'any' OR r.gender_preference = ?) AND (? = 'any' OR p.gender = ?) AND ${notBlocked('u.id')} ORDER BY r.updated_at DESC LIMIT 1000`,
  [id, me.city_id, me.gender, me.gender_preference, me.gender_preference, id, id]);
  const mine = answers(me);
  const ranked = rows.map((r) => ({ r, match: compare(mine, answers(r)) })).sort((a, b) => (b.match.score ?? -1) - (a.match.score ?? -1));
  const { page, limit } = req.input;
  const shown = ranked.slice((page - 1) * limit, page * limit);
  const requests = shown.length ? await query(`SELECT id, sender_id, receiver_id, status FROM roommate_requests WHERE active_key = 1 AND ((sender_id = ? AND receiver_id IN (?)) OR (receiver_id = ? AND sender_id IN (?)))`,
    [id, shown.map((s) => s.r.id), id, shown.map((s) => s.r.id)]) : [];
  ok(res, {
    total: ranked.length, page, pages: Math.ceil(ranked.length / limit),
    items: shown.map(({ r, match }) => {
      const request = requests.find((q) => q.sender_id === r.id || q.receiver_id === r.id);
      return {
        id: r.id, name: r.full_name, photo: r.photo, gender: r.gender, college: r.college, course: r.course, academicYear: r.academic_year, about: r.about, emailVerified: Boolean(r.email_verified_at),
        city: r.city, area: r.area, monthlyBudget: r.monthly_budget, roomType: r.room_type_name, moveInDate: r.move_in_date, match,
        request: request ? { id: request.id, status: request.status, sentByMe: request.sender_id === id } : null,
      };
    }),
  });
}

export async function sendRequest(req, res) {
  const from = req.user.id;
  const { userId: to, message } = req.input;
  if (from === to) throw new AppError(400, 'You cannot send a request to yourself.');
  await transaction(async (conn) => {
    // Locking both students in a fixed order stops two crossing requests from both being created.
    const users = await query("SELECT u.id, u.status, p.show_profile, r.is_active FROM users u JOIN student_profiles p ON p.user_id = u.id LEFT JOIN roommate_preferences r ON r.user_id = u.id WHERE u.id IN (?) ORDER BY u.id FOR UPDATE OF u", [[from, to]], conn);
    const target = users.find((u) => u.id === to);
    if (!target || target.status !== 'active' || !target.show_profile || !target.is_active || await blockBetween(from, to, conn)) throw new AppError(404, 'This student is not looking for roommates now.');
    const open = await one('SELECT sender_id, status FROM roommate_requests WHERE active_key = 1 AND ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))', [from, to, to, from], conn);
    if (open) throw new AppError(409, open.status === 'accepted' ? 'You are already connected.' : open.sender_id === from ? 'You have already sent a request.' : 'This student has already sent you a request. Open Requests to answer it.');
    await query('INSERT INTO roommate_requests (sender_id, receiver_id, message) VALUES (?, ?, ?)', [from, to, message], conn);
  });
  const { full_name: name } = await one('SELECT full_name FROM student_profiles WHERE user_id = ?', [from]);
  await notify(to, { type: 'roommate_request', title: `${name} wants to be your roommate`, body: message, link: '/requests?tab=roommates' });
  ok(res, {}, 201);
}

export async function listRequests(req, res) {
  const id = req.user.id;
  const rows = await query(`SELECT r.id, r.message, r.status, r.created_at, r.sender_id = ? AS mine, u.id AS user_id, u.status AS user_status, p.full_name, p.photo, g.name AS college
    FROM roommate_requests r JOIN users u ON u.id = IF(r.sender_id = ?, r.receiver_id, r.sender_id) JOIN student_profiles p ON p.user_id = u.id LEFT JOIN colleges g ON g.id = p.college_id
    WHERE (r.sender_id = ? OR r.receiver_id = ?) AND ${notBlocked('u.id')} ORDER BY r.status = 'pending' DESC, r.updated_at DESC LIMIT 200`, [id, id, id, id, id, id]);
  ok(res, { items: rows.map((r) => ({ id: r.id, message: r.message, status: r.status, createdAt: r.created_at, sentByMe: Boolean(r.mine), student: { id: r.user_id, name: r.full_name, photo: r.photo, college: r.college } })) });
}

export async function answerRequest(req, res) {
  const { status } = req.input;
  const row = /^\d{1,9}$/.test(req.params.id) && await one('SELECT * FROM roommate_requests WHERE id = ? AND (sender_id = ? OR receiver_id = ?)', [req.params.id, req.user.id, req.user.id]);
  if (!row) throw new AppError(404, 'This request no longer exists.');
  const isReceiver = row.receiver_id === req.user.id;
  const allowed = row.status === 'pending' ? (isReceiver ? ['accepted', 'rejected'] : ['cancelled']) : row.status === 'accepted' ? ['cancelled'] : [];
  if (!allowed.includes(status)) throw new AppError(409, 'This request has already been answered or cannot be changed this way.');
  const { affectedRows } = await query('UPDATE roommate_requests SET status = ? WHERE id = ? AND status = ?', [status, row.id, row.status]);
  if (!affectedRows) throw new AppError(409, 'This request was just changed. Reload and try again.');
  if (status !== 'cancelled') {
    const { full_name: name } = await one('SELECT full_name FROM student_profiles WHERE user_id = ?', [req.user.id]);
    await notify(row.sender_id, { type: `roommate_${status}`, title: `${name} ${status} your roommate request`, body: status === 'accepted' ? 'You can chat with each other now.' : '', link: '/requests?tab=roommates' });
  }
  ok(res, { status });
}
