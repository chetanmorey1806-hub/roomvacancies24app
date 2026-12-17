import { one, query, transaction } from '../config/db.js';
import { discardPrivate, inspect, storePrivate } from '../middleware/upload.js';
import * as listings from '../models/listings.js';
import * as users from '../models/users.js';
import { emailConfigured } from '../services/mail.js';
import { checkOtp, resendOtp } from '../services/otp.js';
import { phoneConfigured, verifiedPhone } from '../services/firebase.js';
import { AppError } from '../utils/errors.js';
import { ok } from '../utils/respond.js';

/* Reports */
const GONE = 'This is no longer available.';
// Returns the id to store, after checking the student can see what they are reporting.
const TARGETS = {
  async listing(id, me) {
    const room = await listings.detail(id, { id: me });
    if (!room || room.mine) return null;
    return (await listings.rowByPublicId(id)).id;
  },
  async user(id, me) {
    return Number(id) !== me && (await one("SELECT id FROM users WHERE id = ? AND role = 'student' AND status <> 'deleted'", [Number(id) || 0]))?.id;
  },
  async message(id, me) {
    return (await one('SELECT x.id FROM messages x JOIN conversation_members m ON m.conversation_id = x.conversation_id AND m.user_id = ? WHERE x.id = ? AND x.sender_id <> ? AND x.deleted_at IS NULL', [me, Number(id) || 0, me]))?.id;
  },
  async post(id, me) {
    return (await one('SELECT id FROM community_posts WHERE id = ? AND author_id <> ? AND deleted_at IS NULL', [Number(id) || 0, me]))?.id;
  },
  async review(id, me) {
    return (await one("SELECT id FROM reviews WHERE id = ? AND author_id <> ? AND status = 'approved'", [Number(id) || 0, me]))?.id;
  },
};
export async function report(req, res) {
  const { type, id, reason, details } = req.input;
  const target = await TARGETS[type](String(id), req.user.id);
  if (!target) throw new AppError(404, GONE);
  try {
    await query('INSERT INTO reports (reporter_id, target_type, target_id, reason, details) VALUES (?, ?, ?, ?, ?)', [req.user.id, type, target, reason, details]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new AppError(409, 'You have already reported this. We are looking at it.');
    throw err;
  }
  ok(res, {}, 201);
}

/* Verification */
export async function status(req, res) {
  const rows = await query(`SELECT v.id, v.kind, v.status, v.admin_note AS note, v.created_at AS createdAt, l.public_id AS listingId, l.title FROM verification_requests v
    LEFT JOIN room_listings l ON l.id = v.listing_id WHERE v.user_id = ? AND (v.listing_id IS NULL OR l.deleted_at IS NULL) ORDER BY v.id DESC LIMIT 50`, [req.user.id]);
  ok(res, { items: rows, mobileReady: phoneConfigured() });
}

// Addresses like gmail.com prove nothing about a college. Without a domain set by an admin, only academic endings are accepted.
const ACADEMIC = /\.(edu|edu\.[a-z]{2}|ac\.[a-z]{2})$/;
export async function sendCollegeCode(req, res) {
  const { email } = req.input;
  const domain = email.split('@')[1];
  const { email_domain: expected } = await one('SELECT g.email_domain FROM student_profiles p LEFT JOIN colleges g ON g.id = p.college_id WHERE p.user_id = ?', [req.user.id]);
  const fits = expected ? domain === expected || domain.endsWith(`.${expected}`) : ACADEMIC.test(`.${domain}`);
  if (!fits) throw new AppError(400, expected ? `Use your college email ending in @${expected}.` : 'This is not a college email we can recognise. Use your student ID card instead.', { field: 'email' });
  if (await one('SELECT user_id FROM student_profiles WHERE college_email = ? AND user_id <> ?', [email, req.user.id])) throw new AppError(409, 'This college email is used on another account.', { field: 'email' });
  await resendOtp(req.user.id, 'college_email', email);
  ok(res, { emailConfigured });
}
// The browser proves the SMS code with Firebase; the number in Firebase's token must be the one on the account.
export async function verifyMobile(req, res) {
  const phone = await verifiedPhone(req.input.idToken);
  if (!req.user.mobile) throw new AppError(400, 'Add your mobile number in My profile first.');
  if (phone !== req.user.mobile) throw new AppError(400, 'The code was sent to a different number from the one on your account.');
  await query('UPDATE users SET mobile_verified_at = NOW() WHERE id = ? AND mobile = ?', [req.user.id, phone]);
  ok(res, { user: await users.ownProfile(req.user.id) });
}

export async function verifyCollegeEmail(req, res) {
  const email = await checkOtp(req.user.id, 'college_email', req.input.code);
  try {
    await query('UPDATE student_profiles SET college_email = ?, college_email_verified_at = NOW() WHERE user_id = ?', [email, req.user.id]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new AppError(409, 'This college email is used on another account.');
    throw err;
  }
  ok(res, { user: await users.ownProfile(req.user.id) });
}

// The photo is kept in private storage, shown only to admins, and deleted as soon as they decide.
export async function requestCheck(req, res) {
  const { kind, listingId } = req.input;
  let listing = null;
  if (kind === 'listing') {
    listing = await listings.rowByPublicId(listingId ?? '');
    if (listing?.user_id !== req.user.id) throw new AppError(404, 'This room is no longer listed.');
    if (listing.status === 'draft') throw new AppError(409, 'Publish the room first.');
    if (listing.verified_at) throw new AppError(409, 'This room is already verified.');
  } else if ((await users.ownProfile(req.user.id)).idVerified) throw new AppError(409, 'Your student ID is already verified.');
  if (!req.file) throw new AppError(400, 'Choose a photo.', { field: 'document' });
  const [file] = inspect([req.file]);
  await storePrivate([file]);
  try {
    await transaction(async (conn) => {
      await one('SELECT id FROM users WHERE id = ? FOR UPDATE', [req.user.id], conn); // one at a time, so two taps make one request
      if (await one("SELECT id FROM verification_requests WHERE user_id = ? AND kind = ? AND listing_id <=> ? AND status = 'pending'", [req.user.id, kind, listing?.id ?? null], conn)) throw new AppError(409, 'You have already sent this. We are checking it.');
      await query('INSERT INTO verification_requests (user_id, listing_id, kind, document) VALUES (?, ?, ?, ?)', [req.user.id, listing?.id ?? null, kind, file.name], conn);
    });
  } catch (err) {
    await discardPrivate([file.name]);
    throw err;
  }
  ok(res, {}, 201);
}
