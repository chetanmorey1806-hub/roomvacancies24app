import path from 'node:path';
import { existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '..');
const file = path.join(ROOT, '.env');
if (process.env.NODE_ENV !== 'test' && existsSync(file)) process.loadEnvFile(file);

const e = process.env;
const production = e.NODE_ENV === 'production';

if (production) {
  const missing = ['DB_USER', 'DB_PASSWORD', 'JWT_SECRET', 'CLIENT_URL', 'SMTP_HOST', 'MAIL_FROM'].filter((k) => !e[k]);
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}
// Tests must only ever use the temporary database made by tests/setup.js.
if ((e.NODE_ENV === 'test' || e.NODE_TEST_CONTEXT) && !e.DB_PORT) throw new Error('Import tests/setup.js before anything that uses the database.');
if (e.JWT_SECRET && e.JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters.');

export const env = {
  production,
  test: e.NODE_ENV === 'test',
  port: Number(e.PORT) || 5025,
  db: { host: e.DB_HOST || '127.0.0.1', port: Number(e.DB_PORT) || 3306, user: e.DB_USER || 'root', password: e.DB_PASSWORD || '', database: e.DB_NAME || 'roomvacancy24' },
  // In development a random secret works, but everyone is logged out on restart of their access token.
  jwtSecret: e.JWT_SECRET || randomBytes(48).toString('hex'),
  clientUrl: (e.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, ''),
  smtp: e.SMTP_HOST ? { host: e.SMTP_HOST, port: Number(e.SMTP_PORT) || 587, user: e.SMTP_USER, password: e.SMTP_PASSWORD } : null,
  mailFrom: e.MAIL_FROM || 'RoomVacancy24 <no-reply@localhost>',
  uploadDir: path.resolve(e.UPLOAD_DIR || path.join(ROOT, 'uploads')),
  // Chat photos. Never served as static files; each request is checked against the chat's members.
  privateDir: path.resolve(e.PRIVATE_DIR || path.join(ROOT, 'private')),
  clientDist: path.resolve(ROOT, e.CLIENT_DIST || '../client/dist'),
};
