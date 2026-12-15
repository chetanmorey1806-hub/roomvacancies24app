import { one, query } from '../config/db.js';
import { AppError } from '../utils/errors.js';
import { otpCode, sha256 } from '../utils/tokens.js';
import { sendOtp } from './mail.js';

const COOLDOWN = 60;
const ATTEMPTS = 5;
// Binding the hash to the user and channel stops one code matching anywhere else.
const hash = (userId, channel, code) => sha256(`${userId}:${channel}:${code}`);

export async function issueOtp(userId, channel, to) {
  const code = otpCode();
  await query('INSERT INTO otp_verifications (user_id, channel, target, code_hash, expires_at) VALUES (?, ?, ?, ?, NOW() + INTERVAL 10 MINUTE)', [userId, channel, to, hash(userId, channel, code)]);
  await sendOtp(to, code);
}

export async function resendOtp(userId, channel, to) {
  const last = await one('SELECT TIMESTAMPDIFF(SECOND, created_at, NOW()) AS age FROM otp_verifications WHERE user_id = ? AND channel = ? ORDER BY id DESC LIMIT 1', [userId, channel]);
  if (last && last.age < COOLDOWN) throw new AppError(429, `Wait ${COOLDOWN - last.age} seconds before asking for another code.`);
  await issueOtp(userId, channel, to).catch((err) => { console.error('OTP email failed:', err.message); throw new AppError(502, 'The email could not be sent. Try again later.'); });
}

// Returns the address the code was sent to.
export async function checkOtp(userId, channel, code) {
  const otp = await one('SELECT id, code_hash, target FROM otp_verifications WHERE user_id = ? AND channel = ? AND used_at IS NULL AND expires_at > NOW() ORDER BY id DESC LIMIT 1', [userId, channel]);
  // Counting the attempt in the same statement that checks the limit keeps parallel guesses within it.
  const counted = otp && await query('UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = ? AND attempts < ?', [otp.id, ATTEMPTS]);
  if (!counted?.affectedRows) throw new AppError(400, 'This code has expired. Ask for a new one.', { field: 'code' });
  if (otp.code_hash !== hash(userId, channel, code)) throw new AppError(400, 'That code is not correct.', { field: 'code' });
  await query('UPDATE otp_verifications SET used_at = NOW() WHERE id = ?', [otp.id]);
  return otp.target;
}
