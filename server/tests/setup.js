// Starts a throwaway MySQL and an API server for the tests. Your own database is never touched.
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createDB } from 'mysql-memory-server';

const uploadDir = mkdtempSync(path.join(os.tmpdir(), 'rv24-test-'));
const privateDir = mkdtempSync(path.join(os.tmpdir(), 'rv24-test-private-'));
const mysql = await createDB({ version: '8.4.x', dbName: 'rv24_test', logLevel: 'ERROR' });
Object.assign(process.env, { NODE_ENV: 'test', DB_HOST: '127.0.0.1', DB_PORT: String(mysql.port), DB_USER: mysql.username, DB_PASSWORD: '', DB_NAME: mysql.dbName, UPLOAD_DIR: uploadDir, PRIVATE_DIR: privateDir });

const { migrate } = await import('../config/migrations.js');
await migrate(() => {});
await migrate(() => {}); // a second run must change nothing
const { app } = await import('../app.js');
const db = await import('../config/db.js');
const { outbox } = await import('../services/mail.js');
const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
const io = (await import('../sockets/index.js')).attachSockets(server);
export const base = `http://127.0.0.1:${server.address().port}`;

export { db, outbox, privateDir, uploadDir };
export async function stop() {
  await io.close();
  server.closeAllConnections();
  await db.pool.end();
  await mysql.stop();
  for (const dir of [uploadDir, privateDir]) rmSync(dir, { recursive: true, force: true });
}

export async function call(method, url, body, { token, cookie } = {}) {
  const form = body instanceof FormData;
  const res = await fetch(base + url, {
    method,
    headers: { ...(token && { authorization: `Bearer ${token}` }), ...(cookie && { cookie }), ...(body && !form && { 'content-type': 'application/json' }) },
    body: form ? body : body && JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, data: json.data, error: json.error, cookie: res.headers.get('set-cookie')?.split(';')[0] };
}

let n = 0;
export const studentInput = (over = {}) => ({
  fullName: `Student ${++n}`, email: `s${n}@example.com`, mobile: `98765${String(n).padStart(5, '0')}`, password: 'secret123', gender: 'male', dateOfBirth: '2004-05-01',
  college: 'COEP', course: 'BTech', branch: '', academicYear: '2nd', city: 'Pune', acceptTerms: true, ...over,
});
export const lastCode = (email) => /\d{6}/.exec(outbox.findLast((m) => m.to === email && m.subject.includes('code')).text)[0];
export async function newStudent({ verified = true, ...over } = {}) {
  const input = studentInput(over);
  const res = await call('POST', '/api/auth/register', input);
  if (res.status !== 201) throw new Error(JSON.stringify(res));
  const auth = { token: res.data.accessToken, cookie: res.cookie };
  if (verified) await call('POST', '/api/auth/verify-email', { code: lastCode(input.email) }, auth);
  return { ...auth, input, id: res.data.user.id };
}

export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
export const room = (over = {}) => ({
  title: 'Roommate needed near COEP', category: 'shared', availableBeds: 1, city: 'Pune', area: 'Shivajinagar', street: 'Lane 4', postalCode: '411005',
  lat: 18.531234, lng: 73.847654, rent: 5000, deposit: 10000, amenities: ['wifi', 'kitchen'], ...over,
});
export function roomForm(data, { intent = 'publish', files = [] } = {}) {
  const form = new FormData();
  form.set('intent', intent);
  form.set('data', JSON.stringify(data));
  for (const f of files) form.append('media', new Blob([f]), 'x.png');
  return form;
}
