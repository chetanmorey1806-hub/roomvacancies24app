// Runs the whole app on a throwaway MySQL, so it can be tried without a database password.
// Everything entered is lost when it stops. Usage: npm run try (from the project folder)
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDB } from 'mysql-memory-server';

console.log('Starting a temporary MySQL. The first run downloads it, which can take a few minutes.');
const db = await createDB({ version: '8.4.x', dbName: 'roomvacancy24', logLevel: 'ERROR' });
const uploads = mkdtempSync(path.join(os.tmpdir(), 'rv24-try-'));
const port = process.env.PORT || '5025';
Object.assign(process.env, {
  NODE_ENV: 'development', PORT: port, CLIENT_URL: `http://localhost:${port}`, UPLOAD_DIR: uploads, PRIVATE_DIR: path.join(uploads, '../', `${path.basename(uploads)}-private`), SMTP_HOST: '',
  DB_HOST: '127.0.0.1', DB_PORT: String(db.port), DB_USER: db.username, DB_PASSWORD: '', DB_NAME: db.dbName,
});
process.on('exit', () => { for (const dir of [uploads, process.env.PRIVATE_DIR]) rmSync(dir, { recursive: true, force: true }); });

const { migrate } = await import('../config/migrations.js');
await migrate(() => {});
const { createAdmin } = await import('../services/admins.js');
const { hashPassword } = await import('../controllers/auth.controller.js');
const password = `${randomBytes(6).toString('hex')}a1`;
await createAdmin({ fullName: 'Trial Admin', email: 'admin@example.com', hash: await hashPassword(password) });
await import('../server.js');
console.log(`TRIAL ADMIN: log in with admin@example.com and password ${password}`);
console.log('TRIAL MODE: all data is deleted when this stops.');
