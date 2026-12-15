import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rv24-'));
process.env.DATA_DIR = dir;
const { app } = await import('./server.js');
const { db } = await import('./db.js');
let server, base;

before(() => new Promise((ok) => { server = app.listen(0, () => { base = `http://localhost:${server.address().port}`; ok(); }); }));
after(() => { server.close(); db.close(); fs.rmSync(dir, { recursive: true }); });

async function call(method, url, body, cookie) {
  const form = body instanceof FormData;
  const res = await fetch(base + url, {
    method,
    headers: { ...(cookie && { cookie }), ...(body && !form && { 'content-type': 'application/json' }) },
    body: form ? body : body && JSON.stringify(body),
  });
  const type = res.headers.get('content-type') ?? '';
  return { status: res.status, cookie: res.headers.get('set-cookie')?.split(';')[0], data: type.includes('json') ? await res.json() : null };
}
const student = (n) => ({ name: `Student ${n}`, email: `s${n}@example.com`, phone: '9876543210', college: 'Test', password: 'secret-pass' });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
function roomForm(over = {}, photo) {
  const f = new FormData();
  const fields = { type: 'shared', title: 'Roommate needed', rent: '4500', beds: '1', city: 'Pune', area: 'Kothrud', phone: '9876543210', lat: '18.5', lng: '73.8', amenities: '["wifi","bogus"]', ...over };
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  if (photo) f.append('photos', new Blob([photo]), 'x.png');
  return f;
}

let a, b;
test('register, duplicate email, login', async () => {
  a = (await call('POST', '/api/register', student(1))).cookie;
  b = (await call('POST', '/api/register', student(2))).cookie;
  assert.ok(a && b);
  assert.equal((await call('POST', '/api/register', student(1))).status, 409);
  assert.equal((await call('POST', '/api/register', { ...student(3), phone: '123' })).data.field, 'phone');
  assert.equal((await call('POST', '/api/login', { email: 's1@example.com', password: 'wrong' })).status, 401);
  assert.equal((await call('POST', '/api/login', { email: 'S1@example.com', password: 'secret-pass' })).status, 200);
});

test('vacancies and photos need a login', async () => {
  for (const url of ['/api/vacancies', '/api/vacancies/1', '/api/my/vacancies', '/api/saved', '/uploads/x.png']) {
    assert.equal((await call('GET', url)).status, 401, url);
  }
  assert.equal((await call('POST', '/api/vacancies', roomForm())).status, 401);
});

test('post, search, save, edit, fill, delete', async () => {
  const made = await call('POST', '/api/vacancies', roomForm({}, PNG), a);
  assert.equal(made.status, 201);
  const { id, photos, amenities } = made.data.item;
  assert.deepEqual(amenities, ['wifi']);
  assert.equal((await call('GET', `/uploads/${photos[0]}`, null, b)).status, 200);

  const count = async (qs) => (await call('GET', `/api/vacancies?${qs}`, null, b)).data.total;
  assert.equal(await count('q=kothrud,pune'), 1);
  assert.equal(await count('q=nagpur'), 0);
  assert.equal(await count('q=%25'), 0);
  assert.equal(await count('type=1bhk'), 0);
  assert.equal(await count('maxRent=4000'), 0);
  assert.equal(await count('gender=girls'), 1);

  assert.equal((await call('GET', `/api/vacancies/${id}`, null, b)).data.item.phone, '9876543210');
  await call('PUT', `/api/saved/${id}`, null, b);
  assert.equal((await call('GET', '/api/saved', null, b)).data.items.length, 1);

  assert.equal((await call('PUT', `/api/vacancies/${id}`, roomForm(), b)).status, 403);
  assert.equal((await call('DELETE', `/api/vacancies/${id}`, null, b)).status, 403);
  assert.equal((await call('PATCH', `/api/vacancies/${id}/status`, { status: 'filled' }, b)).status, 403);

  const edited = await call('PUT', `/api/vacancies/${id}`, roomForm({ rent: '5000', keepPhotos: '[]' }), a);
  assert.equal(edited.data.item.rent, 5000);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'uploads')), []);

  await call('PATCH', `/api/vacancies/${id}/status`, { status: 'filled' }, a);
  assert.equal(await count(''), 0);
  assert.equal((await call('GET', `/api/vacancies/${id}`, null, b)).data.item.phone, null);
  assert.equal((await call('DELETE', `/api/vacancies/${id}`, null, a)).status, 200);
  assert.equal((await call('GET', '/api/saved', null, b)).data.items.length, 0);
});

test('bad input is rejected', async () => {
  assert.equal((await call('POST', '/api/vacancies', roomForm({ rent: 'abc' }), a)).data.field, 'rent');
  assert.equal((await call('POST', '/api/vacancies', roomForm({ city: ' ' }), a)).data.field, 'city');
  assert.equal((await call('POST', '/api/vacancies', roomForm({}, Buffer.from('<script>')), a)).data.field, 'photos');
  assert.equal((await call('GET', '/api/vacancies/abc', null, a)).status, 404);
});

test('people tab: add, find, remove', async () => {
  const me = { type: 'shared', budget: '5000', city: 'Nashik', note: 'Veg' };
  assert.equal((await call('PUT', '/api/my/seeking', { ...me, budget: 'x' }, b)).data.field, 'budget');
  assert.equal((await call('PUT', '/api/my/seeking', me, b)).status, 200);
  const { items } = (await call('GET', '/api/people?q=nashik', null, a)).data;
  assert.equal(items[0].name, 'Student 2');
  assert.equal(JSON.stringify(items).includes('9876543210'), false);
  assert.equal((await call('GET', '/api/people?q=pune', null, a)).data.total, 0);
});

test('chat: only reachable students, unread count, privacy', async () => {
  const c = (await call('POST', '/api/register', student(4))).cookie;
  const id = async (cookie) => (await call('GET', '/api/me', null, cookie)).data.user.id;
  const [A, B] = [await id(a), await id(b)];
  assert.equal((await call('POST', `/api/chats/${A}`, { body: 'hi' }, b)).status, 404); // A has nothing posted
  assert.equal((await call('POST', `/api/chats/${B}`, { body: ' ' }, a)).status, 400);
  assert.equal((await call('POST', `/api/chats/${B}`, { body: 'hello' }, a)).status, 201);
  assert.equal((await call('GET', '/api/me', null, b)).data.unread, 1);
  assert.equal((await call('GET', '/api/chats', null, b)).data.items[0].unread, 1);
  assert.equal((await call('GET', `/api/chats/${A}`, null, b)).data.messages[0].body, 'hello');
  assert.equal((await call('GET', '/api/me', null, b)).data.unread, 0);
  assert.equal((await call('POST', `/api/chats/${A}`, { body: 'reply' }, b)).status, 201); // chat exists now
  assert.equal((await call('GET', `/api/chats/${B}`, null, c)).data.messages.length, 0);
  assert.equal((await call('GET', '/api/chats')).status, 401);
});

test('logout ends the session', async () => {
  await call('POST', '/api/logout', null, a);
  assert.equal((await call('GET', '/api/vacancies', null, a)).status, 401);
});
