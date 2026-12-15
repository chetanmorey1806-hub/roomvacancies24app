import { one } from '../config/db.js';
import { AppError } from '../utils/errors.js';
import { readAccessToken } from '../services/sessions.js';

// The token only says who is asking. Role and status are read from the database every time,
// so a suspension or role change takes effect immediately.
export async function requireAuth(req, res, next) {
  const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
  const userId = token && readAccessToken(token);
  const user = userId && await one('SELECT id, email, mobile, role, status, email_verified_at FROM users WHERE id = ?', [userId]);
  if (!user || user.status !== 'active') throw new AppError(401, 'Log in to continue.', { code: 'UNAUTHENTICATED' });
  req.user = user;
  next();
}

export const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) throw new AppError(403, 'You do not have access to this.');
  next();
};

export function requireVerifiedEmail(req, res, next) {
  if (!req.user.email_verified_at) throw new AppError(403, 'Verify your email first.', { code: 'EMAIL_UNVERIFIED' });
  next();
}

