import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { after, test } from 'node:test';
import { call, db, lastCode, newStudent, outbox, PNG, room, roomForm, stop, studentInput, uploadDir } from './setup.js';

after(stop);
const files = () => readdirSync(uploadDir);

test('registration validates input and refuses duplicates', async () => {
  const input = studentInput();
  assert.equal((await call('POST', '/api/auth/register', { ...input, mobile: '123' })).error.field, 'mobile');
  assert.equal((await call('POST', '/api/auth/register', { ...input, password: 'onlyletters' })).error.field, 'password');
  assert.equal((await call('POST', '/api/auth/register', { ...input, dateOfBirth: '2020-01-01' })).error.field, 'dateOfBirth');
  assert.equal((await call('POST', '/api/auth/register', { ...input, acceptTerms: false })).error.field, 'acceptTerms');
  const made = await call('POST', '/api/auth/register', { ...input, role: 'admin' });
  assert.equal(made.status, 201);
  assert.equal(made.data.user.role, 'student');
  assert.equal((await call('POST', '/api/auth/register', input)).error.field, 'email');
  assert.equal((await call('POST', '/api/auth/register', { ...input, email: 'other@example.com' })).error.field, 'mobile');
  const { password_hash: hash } = await db.one('SELECT password_hash FROM users WHERE email = ?', [input.email]);
  assert.match(hash, /^\$2b\$/);
});

test('login by email or mobile, refresh, logout', async () => {
  const s = await newStudent();
  assert.equal((await call('POST', '/api/auth/login', { identifier: s.input.email, password: 'wrong' })).status, 401);
  assert.equal((await call('POST', '/api/auth/login', { identifier: s.input.email.toUpperCase(), password: 'secret123' })).status, 200);
  const login = await call('POST', '/api/auth/login', { identifier: `+91 ${s.input.mobile}`, password: 'secret123' });
  assert.equal(login.status, 200);
  assert.equal((await call('POST', '/api/auth/refresh', null, { cookie: login.cookie })).data.user.id, s.id);
  await call('POST', '/api/auth/logout', null, { cookie: login.cookie });
  assert.equal((await call('POST', '/api/auth/refresh', null, { cookie: login.cookie })).data.user, null);
  assert.equal((await call('GET', '/api/students/profile', null, { token: 'forged.token.here' })).status, 401);
});

test('email OTP: cooldown, wrong codes, attempt limit', async () => {
  const s = await newStudent({ verified: false });
  assert.equal((await call('POST', '/api/listings', roomForm(room()), s)).error.code, 'EMAIL_UNVERIFIED');
  assert.equal((await call('POST', '/api/auth/send-otp', null, s)).status, 429);
  const code = lastCode(s.input.email);
  const wrong = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/auth/verify-email', { code: wrong }, s)).status, 400);
  assert.equal((await call('POST', '/api/auth/verify-email', { code }, s)).status, 400, 'locked after 5 wrong codes');
  await db.query('UPDATE otp_verifications SET created_at = NOW() - INTERVAL 2 MINUTE WHERE user_id = ?', [s.id]);
  assert.equal((await call('POST', '/api/auth/send-otp', null, s)).status, 200);
  assert.equal((await call('POST', '/api/auth/verify-otp', { code: lastCode(s.input.email) }, s)).data.user.emailVerified, true);
});

test('password reset works once and ends every session', async () => {
  const s = await newStudent();
  assert.equal((await call('POST', '/api/auth/forgot-password', { email: 'nobody@example.com' })).status, 200);
  const before = outbox.length;
  await call('POST', '/api/auth/forgot-password', { email: s.input.email });
  assert.equal(outbox.length, before + 1);
  const token = /#([a-f0-9]{64})/.exec(outbox.at(-1).text)[1];
  assert.equal((await call('POST', '/api/auth/reset-password', { token, password: 'newsecret1' })).status, 200);
  assert.equal((await call('POST', '/api/auth/reset-password', { token, password: 'newsecret2' })).status, 400);
  assert.equal((await call('POST', '/api/auth/refresh', null, s)).data.user, null);
  assert.equal((await call('POST', '/api/auth/login', { identifier: s.input.email, password: 'newsecret1' })).status, 200);
});

test('profile: update, photo, privacy', async () => {
  const [a, b] = [await newStudent(), await newStudent()];
  const { email, password, acceptTerms, ...base } = a.input;
  const update = { ...base, monthlyBudget: '6000', foodPreference: 'veg', about: 'Hi', showProfile: true, role: 'admin' };
  const res = await call('PUT', '/api/students/profile', update, a);
  assert.equal(res.status, 200);
  assert.equal(res.data.user.monthlyBudget, 6000);
  assert.equal(res.data.user.dateOfBirth, '2004-05-01');
  assert.equal(res.data.user.role, 'student');
  assert.equal((await call('PUT', '/api/students/profile', { ...update, mobile: b.input.mobile }, a)).error.field, 'mobile');
  const form = new FormData();
  form.append('photo', new Blob([PNG]), 'me.png');
  assert.ok((await call('PUT', '/api/students/profile/photo', form, a)).data.user.photo.endsWith('.png'));
  const seen = (await call('GET', `/api/students/${a.id}`, null, b)).data.student;
  assert.equal(seen.about, 'Hi');
  for (const key of ['email', 'mobile', 'dateOfBirth']) assert.equal(key in seen, false);
  await call('PUT', '/api/students/profile', { ...update, showProfile: false }, a);
  assert.equal((await call('GET', `/api/students/${a.id}`, null, b)).status, 404);
});

test('listing: publish, privacy, ownership, status, delete', async () => {
  const [a, b] = [await newStudent(), await newStudent()];
  const made = await call('POST', '/api/listings', roomForm({ ...room({ media: [{ file: 1 }, { file: 0 }] }), userId: b.id }, { files: [PNG, PNG] }), a);
  assert.equal(made.status, 201, JSON.stringify(made.error));
  const { id, media } = made.data.listing;
  assert.match(id, /^RV24-[A-Z2-9]{6}$/);
  assert.equal(made.data.listing.mine, true);
  assert.equal(media.length, 2);

  const seen = (await call('GET', `/api/listings/${id}`, null, b)).data.listing;
  assert.deepEqual([seen.street, seen.lat, seen.lng, seen.mobile], ['', 18.53, 73.85, null]);
  const shared = room({ showExactLocation: true, shareMobile: true, media: [{ id: media[1].id }] });
  assert.equal((await call('PUT', `/api/listings/${id}`, roomForm(shared), b)).status, 403);
  const count = files().length;
  assert.equal((await call('PUT', `/api/listings/${id}`, roomForm(shared), a)).data.listing.media.length, 1);
  assert.equal(files().length, count - 1, 'removed photo is deleted from disk');
  const open = (await call('GET', `/api/listings/${id}`, null, b)).data.listing;
  assert.deepEqual([open.street, open.lat, open.mobile], ['Lane 4', 18.531234, a.input.mobile]);

  assert.equal((await call('PATCH', `/api/listings/${id}/status`, { status: 'filled' }, b)).status, 403);
  assert.equal((await call('PATCH', `/api/listings/${id}/status`, { status: 'filled' }, a)).data.listing.status, 'filled');
  assert.equal((await call('GET', `/api/listings/${id}`, null, b)).data.listing.mobile, null);
  assert.equal((await call('DELETE', `/api/listings/${id}`, null, b)).status, 403);
  assert.equal((await call('DELETE', `/api/listings/${id}`, null, a)).status, 200);
  assert.equal((await call('GET', `/api/listings/${id}`, null, a)).status, 404);
  assert.equal((await call('GET', '/api/listings')).status, 401);
});

test('drafts are private and must be complete to publish', async () => {
  const [a, b] = [await newStudent(), await newStudent()];
  const bare = { title: 'Half written', category: 'single' };
  const { id } = (await call('POST', '/api/listings', roomForm(bare, { intent: 'draft' }), a)).data.listing;
  assert.equal((await call('GET', `/api/listings/${id}`, null, b)).status, 404);
  assert.equal((await call('PATCH', `/api/listings/${id}/status`, { status: 'active' }, a)).status, 409);
  assert.ok((await call('PUT', `/api/listings/${id}`, roomForm(bare), a)).error.field);
  assert.equal((await call('PUT', `/api/listings/${id}`, roomForm(room()), a)).data.listing.status, 'active');
  assert.equal((await call('PUT', `/api/listings/${id}`, roomForm(room(), { intent: 'draft' }), a)).status, 400);
});

test('uploads are checked by content', async () => {
  const a = await newStudent();
  const before = files().length;
  const bad = await call('POST', '/api/listings', roomForm(room({ media: [{ file: 0 }] }), { files: [Buffer.from('<script>alert(1)</script>')] }), a);
  assert.deepEqual([bad.status, bad.error.field], [400, 'media']);
  assert.equal(files().length, before);
});

test('search filters, sorting, distance, pagination, expiry', async () => {
  const a = await newStudent();
  const post = async (over) => (await call('POST', '/api/listings', roomForm(room({ city: 'Nashik', ...over })), a)).data.listing.id;
  const cheap = await post({ rent: 3000, area: 'Panchavati', category: 'pg', lat: 20.01, lng: 73.79, amenities: ['wifi'], preferredGender: 'female' });
  const costly = await post({ rent: 9000, area: 'Gangapur Road', lat: 20.2, lng: 73.79, amenities: ['wifi', 'ac'], availableFrom: '2099-01-01' });
  const find = async (qs) => (await call('GET', `/api/listings?q=nashik&${qs}`, null, a)).data.items.map((i) => i.id);
  assert.deepEqual(await find(''), [costly, cheap]);
  assert.deepEqual(await find('sort=rent_low'), [cheap, costly]);
  assert.deepEqual(await find('category=pg,hostel'), [cheap]);
  assert.deepEqual(await find('amenities=wifi,ac'), [costly]);
  assert.deepEqual(await find('maxRent=5000'), [cheap]);
  assert.deepEqual(await find('gender=male'), [costly]);
  assert.deepEqual(await find('availableBy=2030-01-01'), [cheap]);
  assert.deepEqual(await find('lat=20&lng=73.79&sort=nearest'), [cheap, costly]);
  assert.deepEqual(await find('limit=1&page=2'), [cheap]);
  assert.equal((await call('GET', '/api/listings?q=%25%25', null, a)).data.total, 0);
  assert.equal((await call('GET', "/api/listings?q=' OR 1=1 --", null, a)).data.total, 0);
  await db.query('UPDATE room_listings SET expires_at = ? WHERE public_id = ?', ['2020-01-01', cheap]);
  assert.deepEqual(await find(''), [costly]);
});

test('favorites', async () => {
  const [a, b] = [await newStudent(), await newStudent()];
  const { id } = (await call('POST', '/api/listings', roomForm(room()), a)).data.listing;
  assert.equal((await call('POST', '/api/favorites', { listingId: id }, a)).status, 400);
  await call('POST', '/api/favorites', { listingId: id }, b);
  await call('POST', '/api/favorites', { listingId: id }, b);
  await call('PATCH', `/api/listings/${id}/status`, { status: 'filled' }, a);
  const saved = (await call('GET', '/api/favorites', null, b)).data.items;
  assert.deepEqual([saved.length, saved[0].status], [1, 'filled']);
  await call('DELETE', `/api/favorites/${id}`, null, b);
  assert.equal((await call('GET', '/api/favorites', null, b)).data.items.length, 0);
});

test('public home page data hides private fields', async () => {
  const { data } = await call('GET', '/api/site/home');
  assert.ok(data.latest.length && data.faq.length && data.cities.length);
  for (const key of ['street', 'lat', 'mobile', 'owner']) assert.equal(key in data.latest[0], false);
  assert.equal((await call('POST', '/api/site/contact', { name: 'Asha', email: 'a@example.com', message: 'Hello, I need help.' })).status, 201);
});

test('suspend, deactivate and delete an account', async () => {
  const s = await newStudent();
  const { id } = (await call('POST', '/api/listings', roomForm(room({ media: [{ file: 0 }] }), { files: [PNG] }), s)).data.listing;
  await db.query("UPDATE users SET status = 'suspended' WHERE id = ?", [s.id]);
  assert.equal((await call('GET', '/api/students/profile', null, s)).status, 401, 'suspension applies to live tokens');
  assert.equal((await call('POST', '/api/auth/login', { identifier: s.input.email, password: 'secret123' })).status, 403);
  await db.query("UPDATE users SET status = 'active' WHERE id = ?", [s.id]);

  assert.equal((await call('POST', '/api/students/deactivate', { password: 'wrong' }, s)).status, 400);
  assert.equal((await call('POST', '/api/students/deactivate', { password: 'secret123' }, s)).status, 200);
  const viewer = await newStudent();
  assert.equal((await call('GET', `/api/listings/${id}`, null, viewer)).status, 404);
  const back = await call('POST', '/api/auth/login', { identifier: s.input.email, password: 'secret123' });
  assert.equal(back.data.reactivated, true);

  const count = files().length;
  assert.equal((await call('DELETE', '/api/students/account', { password: 'secret123' }, { token: back.data.accessToken })).status, 200);
  assert.equal(files().length, count - 1);
  assert.equal((await call('POST', '/api/auth/login', { identifier: s.input.email, password: 'secret123' })).status, 401);
  assert.equal((await call('POST', '/api/auth/register', studentInput({ email: s.input.email, mobile: s.input.mobile }))).status, 201);
});
