import { one, query, transaction } from '../config/db.js';
import { discard, discardPrivate, inspect, MAX_IMAGES, MAX_VIDEOS, store } from '../middleware/upload.js';
import { parse } from '../middleware/validate.js';
import { notBlocked } from '../models/blocks.js';
import * as listings from '../models/listings.js';
import { getSettings } from '../models/settings.js';
import { notifyMany } from '../services/notify.js';
import { AppError } from '../utils/errors.js';
import { ok } from '../utils/respond.js';
import * as schemas from '../utils/schemas.js';
import { listingId } from '../utils/tokens.js';

const rupees = (n) => `₹${n.toLocaleString('en-IN')}`;
export const savers = async (id) => (await query("SELECT s.user_id AS id FROM saved_rooms s JOIN users u ON u.id = s.user_id WHERE s.listing_id = ? AND u.status = 'active'", [id])).map((r) => r.id);

// Students looking in this city whose budget and gender fit. In the app only: many rooms can be posted in a day.
export async function announce(listing, ownerId) {
  const rows = await query(`SELECT r.user_id AS id FROM roommate_preferences r JOIN users u ON u.id = r.user_id JOIN student_profiles p ON p.user_id = u.id JOIN cities c ON c.id = r.city_id
    WHERE r.is_active AND u.status = 'active' AND r.user_id <> ? AND c.name = ? AND (r.monthly_budget IS NULL OR r.monthly_budget >= ?) AND (? = 'any' OR p.gender = ?) AND ${notBlocked('r.user_id')} LIMIT 500`,
  [ownerId, listing.city, listing.rent, listing.preferredGender, listing.preferredGender, ownerId, ownerId]);
  await notifyMany(rows.map((r) => r.id), { type: 'new_room', title: `New room in ${listing.area}, ${listing.city}`, body: `${listing.title}, ${rupees(listing.rent)} per month`, link: `/rooms/${listing.id}`, email: false });
}
// Runs after the response, so posting a room never waits for other students' notifications.
export const later = (work) => { work.catch((err) => console.error('Background task failed:', err.message)); };

export const search = async (req, res) => ok(res, await listings.search(req.input, req.user.id));
export const mine = async (req, res) => ok(res, { items: await listings.owned(req.user.id) });

export async function get(req, res) {
  const listing = await listings.detail(req.params.id, req.user);
  if (!listing) throw new AppError(404, 'This room is no longer listed.');
  if (!listing.mine) {
    await query('INSERT INTO recent_views (user_id, listing_id) SELECT ?, id FROM room_listings WHERE public_id = ? ON DUPLICATE KEY UPDATE updated_at = NOW()', [req.user.id, listing.id]);
  }
  ok(res, { listing });
}

async function ownRow(req, conn) {
  const row = await listings.rowByPublicId(req.params.id, conn);
  if (!row) throw new AppError(404, 'This room is no longer listed.');
  if (row.user_id !== req.user.id) throw new AppError(403, 'Only the student who posted this room can change it.');
  return row;
}

function readForm(req, mustBeComplete) {
  let data;
  try {
    data = JSON.parse(req.body?.data);
  } catch {
    throw new AppError(400, 'The form could not be read.');
  }
  return parse(mustBeComplete ? schemas.listing : schemas.draft, data);
}

// The Verified badge belongs to the place an admin checked, so it goes when the place or its photos change.
const PLACE = ['category_id', 'city_id', 'area_id', 'street', 'postal_code', 'lat', 'lng'];
const differs = (keys, a, b) => keys.some((k) => a[k] !== b[k]);
function nextStatus(status, approval, changed) {
  if (status === 'draft') return approval ? 'pending' : 'active';
  if (status === 'rejected') return 'pending';
  return approval && changed ? 'pending' : status;
}

// Creates or updates a listing with its amenities and media in one transaction.
async function save(req, res, existing) {
  const publish = req.body?.intent !== 'draft';
  if (existing && existing.status !== 'draft' && !publish) throw new AppError(400, 'A published room cannot go back to draft. Pause it instead.');
  const input = readForm(req, publish);
  const category = await one('SELECT id FROM room_categories WHERE slug = ? AND is_active', [input.category]);
  if (!category) throw new AppError(400, 'Choose a room type.', { field: 'category' });

  const uploads = inspect(req.files ?? [], { video: true });
  const current = existing ? await query('SELECT id, file_name, media_type FROM room_images WHERE listing_id = ?', [existing.id]) : [];
  const media = input.media.map((m) => {
    const found = 'id' in m ? current.find((c) => c.id === m.id) : uploads[m.file];
    if (!found) throw new AppError(400, 'One of the photos is missing. Add it again.', { field: 'media' });
    return 'id' in m ? { name: found.file_name, type: found.media_type } : { name: found.name, type: found.type };
  });
  if (new Set(media.map((m) => m.name)).size !== media.length) throw new AppError(400, 'A photo was added twice.', { field: 'media' });
  const count = (type) => media.filter((m) => m.type === type).length;
  if (count('image') > MAX_IMAGES || count('video') > MAX_VIDEOS) throw new AppError(400, `Add up to ${MAX_IMAGES} photos and ${MAX_VIDEOS} video.`, { field: 'media' });

  const { listingApproval } = await getSettings();
  const mediaChanged = media.length !== current.length || media.some((m) => !current.some((c) => c.file_name === m.name));
  const used = uploads.filter((u) => media.some((m) => m.name === u.name));
  await store(used);
  let publicId = existing?.public_id;
  try {
    await transaction(async (conn) => {
      const row = { ...await listings.columns(conn, input), category_id: category.id };
      let id = existing?.id;
      if (existing) {
        const moved = mediaChanged || differs(PLACE, row, existing);
        if (moved) row.verified_at = null;
        if (row.expires_at !== existing.expires_at) row.expiry_notice_at = null;
        if (publish) row.status = nextStatus(existing.status, listingApproval, moved || differs(['title', 'description'], row, existing));
        // The status is part of the condition, so an edit cannot undo an admin's decision made a moment ago.
        const { affectedRows } = await query('UPDATE room_listings SET ? WHERE id = ? AND status = ?', [row, id, existing.status], conn);
        if (!affectedRows) throw new AppError(409, 'This room was just changed. Reload and try again.');
      } else {
        publicId = listingId();
        ({ insertId: id } = await query('INSERT INTO room_listings SET ?', [{ ...row, user_id: req.user.id, public_id: publicId, status: publish ? nextStatus('draft', listingApproval) : 'draft' }], conn));
      }
      if (publish) await query("UPDATE room_listings SET published_at = NOW() WHERE id = ? AND status = 'active' AND published_at IS NULL", [id], conn);
      await query('DELETE FROM listing_amenities WHERE listing_id = ?', [id], conn);
      if (input.amenities.length) await query('INSERT INTO listing_amenities (listing_id, amenity_id) SELECT ?, id FROM room_amenities WHERE slug IN (?)', [id, input.amenities], conn);
      await query('DELETE FROM room_images WHERE listing_id = ?', [id], conn);
      if (media.length) await query('INSERT INTO room_images (listing_id, file_name, media_type, sort_order) VALUES ?', [media.map((m, i) => [id, m.name, m.type, i])], conn);
    });
  } catch (err) {
    await discard(used.map((u) => u.name));
    throw err;
  }
  await discard(current.map((c) => c.file_name).filter((name) => !media.some((m) => m.name === name)));
  const listing = await listings.detail(publicId, req.user);
  ok(res, { listing }, existing ? 200 : 201);
  if (listing.status === 'active' && !existing?.published_at) later(announce(listing, req.user.id));
  else if (listing.status === 'active' && existing.rent !== listing.rent) {
    later(savers(existing.id).then((ids) => notifyMany(ids, { type: 'saved_room', title: `Rent changed to ${rupees(listing.rent)}`, body: `${listing.title}, a room you saved`, link: `/rooms/${listing.id}` })));
  }
}

export const create = (req, res) => save(req, res, null);
export const update = async (req, res) => save(req, res, await ownRow(req));

const ALLOWED = { active: ['paused', 'filled'], paused: ['active', 'filled'], filled: ['active'] }; // a draft is published from its form
export async function setStatus(req, res) {
  const row = await ownRow(req);
  const { status } = req.input;
  if (!ALLOWED[row.status]?.includes(status)) throw new AppError(409, { draft: 'Open the draft and publish it from there.', pending: 'This room is waiting for approval.', rejected: 'Edit the room and send it again.' }[row.status] ?? `This room is already ${row.status}.`);
  const { affectedRows } = await query('UPDATE room_listings SET status = ? WHERE id = ? AND status = ?', [status, row.id, row.status]);
  if (!affectedRows) throw new AppError(409, 'This room was just changed. Reload and try again.');
  ok(res, { listing: await listings.detail(row.public_id, req.user) });
  if (status === 'filled') later(savers(row.id).then((ids) => notifyMany(ids, { type: 'saved_room', title: 'A room you saved is filled', body: row.title, link: '/saved' })));
}

export async function remove(req, res) {
  const row = await ownRow(req);
  const media = await query('SELECT file_name FROM room_images WHERE listing_id = ?', [row.id]);
  const documents = await query('SELECT document FROM verification_requests WHERE listing_id = ? AND document IS NOT NULL', [row.id]);
  const waiting = await query('SELECT student_id AS id FROM room_visit_requests WHERE listing_id = ? AND active_key = 1', [row.id]);
  await transaction(async (conn) => {
    await query("UPDATE room_visit_requests SET status = 'cancelled' WHERE listing_id = ? AND active_key = 1", [row.id], conn);
    await query('DELETE FROM verification_requests WHERE listing_id = ?', [row.id], conn);
    await query('UPDATE room_listings SET deleted_at = NOW() WHERE id = ?', [row.id], conn);
    await query('DELETE FROM room_images WHERE listing_id = ?', [row.id], conn);
    await query('DELETE FROM saved_rooms WHERE listing_id = ?', [row.id], conn);
  });
  await discard(media.map((m) => m.file_name));
  await discardPrivate(documents.map((d) => d.document));
  ok(res);
  later(notifyMany(waiting.map((w) => w.id), { type: 'visit_cancel', title: 'A room you asked about was removed', body: row.title, link: '/requests' }));
}

/* Favorites */
export const favorites = async (req, res) => ok(res, { items: await listings.savedBy(req.user.id) });

export async function addFavorite(req, res) {
  const listing = await listings.detail(req.input.listingId, req.user);
  if (!listing) throw new AppError(404, 'This room is no longer listed.');
  if (listing.mine) throw new AppError(400, 'This is your own room.');
  await query('INSERT IGNORE INTO saved_rooms (user_id, listing_id) SELECT ?, id FROM room_listings WHERE public_id = ?', [req.user.id, listing.id]);
  ok(res, { saved: true });
}

export async function removeFavorite(req, res) {
  await query('DELETE s FROM saved_rooms s JOIN room_listings l ON l.id = s.listing_id WHERE s.user_id = ? AND l.public_id = ?', [req.user.id, req.params.id]);
  ok(res, { saved: false });
}
