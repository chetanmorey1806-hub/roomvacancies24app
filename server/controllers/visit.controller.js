import { one, query } from '../config/db.js';
import { notBlocked } from '../models/blocks.js';
import * as listings from '../models/listings.js';
import { notify } from '../services/notify.js';
import { AppError } from '../utils/errors.js';
import { ok } from '../utils/respond.js';

const when = (date) => new Date(date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const nameOf = async (id) => (await one('SELECT full_name FROM student_profiles WHERE user_id = ?', [id])).full_name;

export async function create(req, res) {
  const { listingId, kind, visitAt, message } = req.input;
  const listing = await listings.detail(listingId, req.user);
  if (!listing || (!listing.mine && listing.status !== 'active')) throw new AppError(404, 'This room is not open now.');
  if (listing.mine) throw new AppError(400, 'This is your own room.');
  const row = await listings.rowByPublicId(listingId);
  try {
    await query('INSERT INTO room_visit_requests (listing_id, student_id, kind, visit_at, message) VALUES (?, ?, ?, ?, ?)', [row.id, req.user.id, kind, kind === 'visit' ? visitAt : null, message]);
  } catch (err) {
    // The database allows one open request per student and room, even if two arrive together.
    if (err.code === 'ER_DUP_ENTRY') throw new AppError(409, 'You already have an open request for this room.');
    throw err;
  }
  const name = await nameOf(req.user.id);
  await notify(row.user_id, { type: 'visit_request', title: kind === 'visit' ? `${name} wants to visit your room` : `${name} is interested in your room`, body: `${row.title}${kind === 'visit' ? `, ${when(visitAt)}` : ''}${message ? `. “${message}”` : ''}`, link: '/requests' });
  ok(res, {}, 201);
}

export async function list(req, res) {
  const id = req.user.id;
  const rows = await query(`SELECT v.*, l.public_id, l.title, l.user_id AS owner_id, l.deleted_at, u.id AS other_id, p.full_name, p.photo, g.name AS college
    FROM room_visit_requests v JOIN room_listings l ON l.id = v.listing_id JOIN users u ON u.id = IF(l.user_id = ?, v.student_id, l.user_id)
    JOIN student_profiles p ON p.user_id = u.id LEFT JOIN colleges g ON g.id = p.college_id
    WHERE (l.user_id = ? OR v.student_id = ?) AND ${notBlocked('u.id')} ORDER BY v.active_key = 1 DESC, v.updated_at DESC, v.id DESC LIMIT 300`, [id, id, id, id, id]);
  ok(res, { items: rows.map((v) => ({
    id: v.id, kind: v.kind, status: v.status, message: v.message, visitAt: v.visit_at, suggestedAt: v.suggested_at, selected: Boolean(v.is_selected), createdAt: v.created_at,
    received: v.owner_id === id, room: { id: v.deleted_at ? null : v.public_id, title: v.title }, student: { id: v.other_id, name: v.full_name, photo: v.photo, college: v.college },
  })) });
}

// Every change a request can go through: who may do it, from which state, what it sets, and what the other student is told.
const OPEN = ['pending', 'accepted', 'visit_scheduled'];
const ACTIONS = {
  accept: { by: 'owner', from: ['pending'], check: (v) => !v.suggested_at, set: (v) => ({ status: v.visit_at ? 'visit_scheduled' : 'accepted' }), tell: (n, v) => (v.visit_at ? `Visit confirmed for ${when(v.visit_at)}` : `${n} accepted your request`) },
  reject: { by: 'owner', from: ['pending'], set: () => ({ status: 'rejected', suggested_at: null }), tell: (n) => `${n} declined your request` },
  suggest: { by: 'owner', from: OPEN, time: true, set: (v, at) => ({ kind: 'visit', status: 'pending', suggested_at: at }), tell: (n, v, at) => `${n} suggested visiting on ${when(at)}` },
  // Either side may record the visit, so nobody can stop a review by not marking it.
  complete: { by: 'either', from: ['visit_scheduled'], check: (v) => v.visit_at <= new Date(), problem: 'You can mark this done after the visit time.', set: () => ({ status: 'completed' }) },
  select: { by: 'owner', from: ['accepted', 'visit_scheduled', 'completed'], set: () => ({ is_selected: true }), tell: (n) => `${n} selected you as a roommate` },
  unselect: { by: 'owner', from: ['accepted', 'visit_scheduled', 'completed'], set: () => ({ is_selected: false }) },
  accept_time: { by: 'student', from: ['pending'], check: (v) => v.suggested_at && v.suggested_at > new Date(), problem: 'That time has passed. Ask for another one.', set: (v) => ({ status: 'visit_scheduled', visit_at: v.suggested_at, suggested_at: null }), tell: (n, v) => `${n} agreed to visit on ${when(v.suggested_at)}` },
  ask_visit: { by: 'student', from: ['pending', 'accepted', 'visit_scheduled'], time: true, set: (v, at) => ({ kind: 'visit', status: 'pending', visit_at: at, suggested_at: null }), tell: (n, v, at) => `${n} asks to visit on ${when(at)}` },
  cancel: { by: 'either', from: OPEN, set: () => ({ status: 'cancelled', suggested_at: null, is_selected: false }), tell: (n) => `${n} cancelled the request` },
};

export async function change(req, res) {
  const { action, visitAt } = req.input;
  const rule = ACTIONS[action];
  const v = /^\d{1,9}$/.test(req.params.id) && await one(`SELECT v.*, l.user_id AS owner_id, l.title FROM room_visit_requests v JOIN room_listings l ON l.id = v.listing_id
    WHERE v.id = ? AND (l.user_id = ? OR v.student_id = ?)`, [req.params.id, req.user.id, req.user.id]);
  if (!v) throw new AppError(404, 'This request no longer exists.');
  const role = v.owner_id === req.user.id ? 'owner' : 'student';
  if (rule.by !== 'either' && rule.by !== role) throw new AppError(403, 'You cannot do this.');
  if (!rule.from.includes(v.status)) throw new AppError(409, 'This request has changed. Reload and try again.');
  if (rule.check && !rule.check(v)) throw new AppError(409, rule.problem ?? 'Wait for the student to answer your suggested time.');
  if (rule.time && !visitAt) throw new AppError(400, 'Choose a date and time.', { field: 'visitAt' });
  // The time columns are part of the condition, so nobody can confirm a time that was changed a moment ago.
  const { affectedRows } = await query('UPDATE room_visit_requests SET ? WHERE id = ? AND status = ? AND visit_at <=> ? AND suggested_at <=> ?', [rule.set(v, visitAt), v.id, v.status, v.visit_at, v.suggested_at]);
  if (!affectedRows) throw new AppError(409, 'This request was just changed. Reload and try again.');
  if (rule.tell) await notify(role === 'owner' ? v.student_id : v.owner_id, { type: `visit_${action}`, title: rule.tell(await nameOf(req.user.id), v, visitAt), body: v.title, link: '/requests' });
  ok(res);
}
