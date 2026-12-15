import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { one, query } from '../config/db.js';
import { randomToken, sha256 } from '../utils/tokens.js';

const REFRESH_DAYS = 30;
const COOKIE = 'rv24_refresh';
const cookie = { httpOnly: true, sameSite: 'lax', secure: env.production, path: '/api/auth' };

export const accessToken = (userId) => jwt.sign({}, env.jwtSecret, { subject: String(userId), expiresIn: '15m', algorithm: 'HS256' });

export function readAccessToken(token) {
  try {
    return Number(jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] }).sub);
  } catch {
    return null;
  }
}

export const tokenExpiry = (token) => jwt.decode(token).exp * 1000;

export async function startSession(res, userId) {
  const token = randomToken();
  await query('INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, NOW() + INTERVAL ? DAY)', [userId, sha256(token), REFRESH_DAYS]);
  await query('DELETE FROM refresh_tokens WHERE expires_at < NOW()');
  res.cookie(COOKIE, token, { ...cookie, maxAge: REFRESH_DAYS * 86_400_000 });
  return accessToken(userId);
}

const readCookie = (req) => (typeof req.cookies[COOKIE] === 'string' ? sha256(req.cookies[COOKIE]) : null);

export async function sessionUser(req) {
  const hash = readCookie(req);
  return hash && one("SELECT u.id FROM refresh_tokens r JOIN users u ON u.id = r.user_id WHERE r.token_hash = ? AND r.expires_at > NOW() AND u.status = 'active'", [hash]);
}

export async function endSession(req, res) {
  const hash = readCookie(req);
  if (hash) await query('DELETE FROM refresh_tokens WHERE token_hash = ?', [hash]);
  res.clearCookie(COOKIE, cookie);
}

export const endAllSessions = (userId, conn) => query('DELETE FROM refresh_tokens WHERE user_id = ?', [userId], conn);
