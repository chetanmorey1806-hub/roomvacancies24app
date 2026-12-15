import bcrypt from 'bcrypt';
import { one, query, transaction } from '../config/db.js';
import * as users from '../models/users.js';
import { emailConfigured, sendReset } from '../services/mail.js';
import { checkOtp, issueOtp, resendOtp } from '../services/otp.js';
import { accessToken, endAllSessions, endSession, sessionUser, startSession } from '../services/sessions.js';
import { disconnectUser } from '../sockets/index.js';
import { AppError } from '../utils/errors.js';
import { ok } from '../utils/respond.js';
import { randomToken, sha256 } from '../utils/tokens.js';

const ROUNDS = process.env.NODE_ENV === 'test' ? 4 : 12;
export const hashPassword = (password) => bcrypt.hash(password, ROUNDS);
const DUMMY = bcrypt.hashSync('no-such-user', ROUNDS);

export async function register(req, res) {
  const { email, mobile, password, acceptTerms, ...input } = req.input;
  const hash = await hashPassword(password);
  const userId = await transaction(async (conn) => {
    const { insertId } = await query('INSERT INTO users (email, mobile, password_hash, last_login_at) VALUES (?, ?, ?, NOW())', [email, mobile, hash], conn);
    await query('INSERT INTO student_profiles SET ?, terms_accepted_at = NOW()', [{ user_id: insertId, ...await users.profileColumns(conn, input) }], conn);
    return insertId;
  }).catch((err) => {
    if (err.code !== 'ER_DUP_ENTRY') throw err;
    const isMobile = err.sqlMessage.includes('uq_users_mobile');
    throw new AppError(409, `This ${isMobile ? 'mobile number' : 'email'} already has an account. Log in instead.`, { field: isMobile ? 'mobile' : 'email' });
  });
  // The account exists even if the email fails; the student can ask for another code.
  await issueOtp(userId, 'email', email).catch((err) => console.error('OTP email failed:', err.message));
  const token = await startSession(res, userId);
  ok(res, { accessToken: token, user: await users.ownProfile(userId), emailConfigured }, 201);
}

export async function login(req, res) {
  const user = await users.byIdentifier(req.input.identifier);
  const matches = await bcrypt.compare(req.input.password, user?.password_hash ?? DUMMY);
  if (!user || !matches || user.status === 'deleted') throw new AppError(401, 'Email, mobile number or password is incorrect.', { field: 'password' });
  if (user.status === 'suspended') throw new AppError(403, `This account is suspended.${user.suspended_reason ? ` Reason: ${user.suspended_reason}` : ''} Use the Contact page if you think this is a mistake.`);
  await query("UPDATE users SET status = 'active', last_login_at = NOW() WHERE id = ?", [user.id]); // logging in reactivates a deactivated account
  const token = await startSession(res, user.id);
  ok(res, { accessToken: token, user: await users.ownProfile(user.id), reactivated: user.status === 'deactivated' });
}

export async function refresh(req, res) {
  const session = await sessionUser(req);
  if (!session) return ok(res, { accessToken: null, user: null });
  ok(res, { accessToken: accessToken(session.id), user: await users.ownProfile(session.id) });
}

export async function logout(req, res) {
  await endSession(req, res);
  ok(res);
}

export async function sendCode(req, res) {
  if (req.user.email_verified_at) throw new AppError(409, 'Your email is already verified.');
  await resendOtp(req.user.id, 'email', req.user.email);
  ok(res, { emailConfigured });
}

export async function verifyEmail(req, res) {
  if (!req.user.email_verified_at) {
    await checkOtp(req.user.id, 'email', req.input.code);
    await query('UPDATE users SET email_verified_at = NOW() WHERE id = ?', [req.user.id]);
  }
  ok(res, { user: await users.ownProfile(req.user.id) });
}

export async function resetToken(userId) {
  const token = randomToken();
  await query('INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, NOW() + INTERVAL 30 MINUTE)', [userId, sha256(token)]);
  return token;
}

export async function forgotPassword(req, res) {
  const user = await users.byEmail(req.input.email);
  if (user && ['active', 'deactivated'].includes(user.status)) {
    const token = await resetToken(user.id);
    // Not awaited: the response must not reveal, by timing or error, whether the email is registered.
    sendReset(user.email, token).catch((err) => console.error('Reset email failed:', err.message));
  }
  ok(res, { emailConfigured });
}

export async function resetPassword(req, res) {
  const hash = await hashPassword(req.input.password);
  const userId = await transaction(async (conn) => {
    const row = await one('SELECT id, user_id FROM password_reset_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW() FOR UPDATE', [sha256(req.input.token)], conn);
    if (!row) throw new AppError(400, 'This reset link has expired or was already used. Ask for a new one.');
    await query('UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [row.user_id], conn);
    await query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, row.user_id], conn);
    await endAllSessions(row.user_id, conn);
    return row.user_id;
  });
  disconnectUser(userId);
  ok(res);
}
