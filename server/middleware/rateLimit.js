import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

const limiter = (minutes, limit, message, extra = {}) => rateLimit({
  windowMs: minutes * 60_000,
  limit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => env.test && !process.env.TEST_RATE_LIMIT,
  handler: (req, res) => res.status(429).json({ success: false, error: { message, code: 'RATE_LIMITED' } }),
  ...extra,
});

// A whole hostel or college can share one IP address, so limits that only know the IP are loose
// and the strict ones also count per account.
const perStudent = { keyGenerator: (req) => `student:${req.user.id}` };
const perAccount = { keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${String(req.body?.identifier ?? req.body?.email ?? '').trim().toLowerCase().slice(0, 120)}` };

export const apiLimit = limiter(1, 3000, 'Too many requests. Wait a minute and try again.');
export const loginLimit = limiter(15, 10, 'Too many attempts. Try again in 15 minutes.', { skipSuccessfulRequests: true, ...perAccount });
export const loginNetworkLimit = limiter(15, 200, 'Too many failed logins from this network. Try again in 15 minutes.', { skipSuccessfulRequests: true });
export const passwordLimit = limiter(15, 10, 'Too many attempts. Try again in 15 minutes.', { skipSuccessfulRequests: true, ...perStudent });
export const registerLimit = limiter(60, 200, 'Too many registrations from this network. Try again later.');
export const otpLimit = limiter(15, 5, 'Too many codes requested. Try again in 15 minutes.', perStudent);
export const emailLimit = limiter(15, 5, 'Too many emails requested. Try again in 15 minutes.', perAccount);
export const contactLimit = limiter(60, 30, 'Too many messages. Try again later.');
export const messageLimit = limiter(1, 40, 'You are sending messages too quickly. Wait a minute.', perStudent);
export const requestLimit = limiter(60, 30, 'You have sent many requests. Try again in an hour.', perStudent);
