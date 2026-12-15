import { one, query } from '../config/db.js';
import { notBlocked } from './blocks.js';
import { rating } from './reviews.js';
import { areaId, cityId, collegeId } from './reference.js';

const TODAY = "DATE(NOW() + INTERVAL 330 MINUTE)"; // the date in India; the database clock is UTC
const VISIBLE = `l.status = 'active' AND l.deleted_at IS NULL AND (l.expires_at IS NULL OR l.expires_at >= ${TODAY}) AND u.status = 'active'`;
const FROM = `FROM room_listings l JOIN users u ON u.id = l.user_id JOIN student_profiles p ON p.user_id = u.id
  JOIN room_categories k ON k.id = l.category_id LEFT JOIN cities c ON c.id = l.city_id LEFT JOIN areas a ON a.id = l.area_id LEFT JOIN colleges g ON g.id = l.college_id`;
const COVER = "(SELECT file_name FROM room_images i WHERE i.listing_id = l.id AND i.media_type = 'image' ORDER BY sort_order, id LIMIT 1) AS cover";
const STATUS = `IF(l.status IN ('active', 'paused') AND l.expires_at < ${TODAY}, 'expired', l.status) AS shown_status`;
// Distances use the rounded position unless the owner shares the exact one, so nobody can work it out from search results.
const LAT = 'IF(l.show_exact_location, l.lat, ROUND(l.lat, 2))';
const LNG = 'IF(l.show_exact_location, l.lng, ROUND(l.lng, 2))';

const card = (r) => ({
  id: r.public_id, title: r.title, category: r.category, categoryName: r.category_name, rent: r.rent, deposit: r.deposit, availableBeds: r.available_beds,
  preferredGender: r.preferred_gender, furnishing: r.furnishing, city: r.city, area: r.area, cover: r.cover, status: r.shown_status,
  availableFrom: r.available_from, publishedAt: r.published_at, verified: Boolean(r.verified_at),
  ...(r.saved !== undefined && { saved: Boolean(r.saved) }),
  ...(r.distance != null && { distanceKm: Math.round(r.distance * 10) / 10 }),
});
const CARD = `l.*, k.slug AS category, k.name AS category_name, c.name AS city, a.name AS area, ${COVER}, ${STATUS}`;
const SAVED = 'EXISTS (SELECT 1 FROM saved_rooms s WHERE s.listing_id = l.id AND s.user_id = ?) AS saved';

export async function latest(limit) {
  return (await query(`SELECT ${CARD} ${FROM} WHERE ${VISIBLE} ORDER BY l.published_at DESC, l.id DESC LIMIT ?`, [limit])).map(card);
}

export const popularCities = () => query(`SELECT c.name, COUNT(*) AS rooms ${FROM} WHERE ${VISIBLE} GROUP BY c.id ORDER BY rooms DESC, c.name LIMIT 8`);

export async function search(f, userId) {
  const where = [VISIBLE, notBlocked('l.user_id')];
  const args = [userId, userId];
  const add = (sql, ...values) => { where.push(sql); args.push(...values); };
  for (const word of f.q.split(/[\s,]+/).filter(Boolean)) {
    add("CONCAT_WS(' ', l.title, a.name, c.name, g.name, l.postal_code) LIKE ?", `%${word.replace(/[\\%_]/g, '\\$&')}%`);
  }
  if (f.verified) add('l.verified_at IS NOT NULL');
  if (f.category.length) add('k.slug IN (?)', f.category);
  if (f.gender) add("l.preferred_gender IN ('any', ?)", f.gender);
  if (f.minRent) add('l.rent >= ?', f.minRent);
  if (f.maxRent !== undefined) add('l.rent <= ?', f.maxRent);
  if (f.maxDeposit !== undefined) add('l.deposit <= ?', f.maxDeposit);
  if (f.maxCollegeDistance !== undefined) add('l.college_distance_km <= ?', f.maxCollegeDistance);
  if (f.availableBy) add('(l.available_from IS NULL OR l.available_from <= ?)', f.availableBy);
  if (f.furnishing) add('l.furnishing = ?', f.furnishing);
  if (f.food) add("l.food_preference IN ('any', ?)", f.food);
  const amenities = [...new Set(f.amenities)];
  if (amenities.length) add('(SELECT COUNT(*) FROM listing_amenities la JOIN room_amenities ra ON ra.id = la.amenity_id WHERE la.listing_id = l.id AND ra.slug IN (?)) = ?', amenities, amenities.length);

  const near = f.lat !== undefined && f.lng !== undefined;
  const distance = near ? `, 12742 * ASIN(SQRT(POW(SIN(RADIANS(${LAT} - ?) / 2), 2) + COS(RADIANS(?)) * COS(RADIANS(${LAT})) * POW(SIN(RADIANS(${LNG} - ?) / 2), 2))) AS distance` : '';
  const order = {
    rent_low: 'l.rent, l.id DESC', rent_high: 'l.rent DESC, l.id DESC', deposit_low: 'l.deposit, l.id DESC',
    ...(near && { nearest: 'distance IS NULL, distance, l.id DESC' }),
  }[f.sort] ?? 'l.published_at DESC, l.id DESC';
  const filter = where.join(' AND ');
  const { total } = await one(`SELECT COUNT(*) AS total ${FROM} WHERE ${filter}`, args);
  const rows = await query(`SELECT ${CARD}, ${SAVED}${distance} ${FROM} WHERE ${filter} ORDER BY ${order} LIMIT ? OFFSET ?`,
    [userId, ...(near ? [f.lat, f.lat, f.lng] : []), ...args, f.limit, (f.page - 1) * f.limit]);
  return { items: rows.map(card), total, page: f.page, pages: Math.ceil(total / f.limit) };
}

export async function owned(userId) {
  return (await query(`SELECT ${CARD} ${FROM} WHERE l.user_id = ? AND l.deleted_at IS NULL ORDER BY l.id DESC`, [userId])).map((r) => ({ ...card(r), reviewNote: r.status === 'rejected' ? r.review_note : null }));
}

// Keeps filled, paused and expired rooms in the saved list so the student can see what happened to them.
export async function savedBy(userId) {
  return (await query(`SELECT ${CARD}, 1 AS saved, s.list_id ${FROM} JOIN saved_rooms s ON s.listing_id = l.id AND s.user_id = ?
    WHERE l.deleted_at IS NULL AND l.status IN ('active', 'paused', 'filled') AND u.status = 'active' AND ${notBlocked('l.user_id')} ORDER BY s.created_at DESC, l.id DESC`, [userId, userId, userId])).map((r) => ({ ...card(r), listId: r.list_id }));
}

export async function recentBy(userId) {
  return (await query(`SELECT ${CARD}, ${SAVED} ${FROM} JOIN recent_views w ON w.listing_id = l.id AND w.user_id = ? WHERE l.deleted_at IS NULL AND l.status IN ('active', 'paused', 'filled') AND u.status = 'active' AND ${notBlocked('l.user_id')} ORDER BY w.updated_at DESC, l.id DESC LIMIT 30`,
    [userId, userId, userId, userId])).map(card);
}

export const rowByPublicId = (publicId, conn) => one('SELECT * FROM room_listings WHERE public_id = ? AND deleted_at IS NULL', [publicId], conn);

// viewer.staff: an admin sees every room with its full address, whatever its status.
export async function detail(publicId, viewer) {
  const r = await one(`SELECT ${CARD}, ${SAVED}, g.name AS college, c.state, p.full_name, p.photo AS owner_photo, p.show_profile, p.id_verified_at, p.college_email_verified_at, u.mobile, u.email_verified_at, u.status AS owner_status
    ${FROM} WHERE l.public_id = ? AND l.deleted_at IS NULL AND ${notBlocked('l.user_id')}`, [viewer.id, publicId, viewer.id, viewer.id]);
  const mine = r?.user_id === viewer.id;
  const full = mine || viewer.staff;
  if (!r || (!full && (r.owner_status !== 'active' || !['active', 'filled', 'paused', 'expired'].includes(r.shown_status)))) return null;
  const media = await query('SELECT id, file_name AS name, media_type AS type FROM room_images WHERE listing_id = ? ORDER BY sort_order, id', [r.id]);
  const amenities = await query('SELECT ra.slug, ra.name FROM listing_amenities la JOIN room_amenities ra ON ra.id = la.amenity_id WHERE la.listing_id = ? ORDER BY ra.sort_order', [r.id]);
  const request = mine ? null : await one('SELECT id, status FROM room_visit_requests WHERE listing_id = ? AND student_id = ? AND active_key = 1', [r.id, viewer.id]);
  const exact = full || Boolean(r.show_exact_location);
  const round = (v) => (v == null ? null : exact ? v : Math.round(v * 100) / 100);
  return {
    ...card(r),
    mine, media, amenities, request,
    description: r.description, currentRoommates: r.current_roommates, state: r.state,
    street: exact ? r.street : '', postalCode: exact ? r.postal_code : '', lat: round(r.lat), lng: round(r.lng), exactLocation: Boolean(r.show_exact_location),
    college: r.college, collegeDistanceKm: r.college_distance_km,
    maintenance: r.maintenance, electricity: r.electricity, water: r.water, brokerage: r.brokerage, otherCharges: r.other_charges,
    foodPreference: r.food_preference, smoking: r.smoking, sleepSchedule: r.sleep_schedule, tenantType: r.tenant_type, expiresAt: r.expires_at, updatedAt: r.updated_at,
    owner: { id: r.show_profile || full ? r.user_id : null, name: r.full_name, photo: r.owner_photo, emailVerified: Boolean(r.email_verified_at), idVerified: Boolean(r.id_verified_at), collegeEmailVerified: Boolean(r.college_email_verified_at) },
    rating: await rating('listing_id', r.id),
    mobile: r.share_mobile && (full || r.shown_status === 'active') ? r.mobile : null,
    ...(full && { shareMobile: Boolean(r.share_mobile), reviewNote: r.review_note }),
  };
}

export async function columns(conn, input) {
  const city = await cityId(conn, input.city, input.state);
  return {
    title: input.title, description: input.description, furnishing: input.furnishing, preferred_gender: input.preferredGender,
    available_beds: input.availableBeds, current_roommates: input.currentRoommates, city_id: city, area_id: await areaId(conn, city, input.area),
    street: input.street, postal_code: input.postalCode, lat: input.lng == null ? null : input.lat, lng: input.lat == null ? null : input.lng,
    show_exact_location: input.showExactLocation, share_mobile: input.shareMobile, college_id: await collegeId(conn, input.college), college_distance_km: input.collegeDistanceKm,
    rent: input.rent, deposit: input.deposit, maintenance: input.maintenance, electricity: input.electricity, water: input.water, brokerage: input.brokerage, other_charges: input.otherCharges,
    food_preference: input.foodPreference, smoking: input.smoking, sleep_schedule: input.sleepSchedule, tenant_type: input.tenantType,
    available_from: input.availableFrom, expires_at: input.expiresAt,
  };
}
