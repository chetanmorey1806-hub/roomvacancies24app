import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { after, test } from 'node:test';
import { base, call, db, lastCode, newStudent, outbox, PNG, privateDir, room, roomForm, stop } from './setup.js';

// Loaded after setup.js has pointed the app at the temporary database.
const { createAdmin } = await import('../services/admins.js');
const { hashPassword } = await import('../controllers/auth.controller.js');
after(stop);
let n = 0;
async function newAdmin() {
  const email = `admin${++n}@example.com`;
  await createAdmin({ fullName: 'Asha Admin', email, hash: await hashPassword('secret123') });
  const res = await call('POST', '/api/auth/login', { identifier: email, password: 'secret123' });
  return { token: res.data.accessToken, id: res.data.user.id, email };
}
const admin = await newAdmin();
const put = (s, id, over) => call('PUT', `/api/listings/${id}`, roomForm(room(over)), s);
const post = async (s, over) => (await call('POST', '/api/listings', roomForm(room(over)), s)).data.listing;
const notes = async (s) => (await call('GET', '/api/notifications', null, s)).data.items;
const until = async (check) => { for (let i = 0; i < 40; i++) { const v = await check(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } throw new Error('Timed out'); };
const told = (s, type) => until(async () => (await notes(s)).find((x) => x.type === type));
const adm = (method, url, data, who = admin) => call(method, `/api/admin${url}`, data, who);
const photo = (fields) => { const f = new FormData(); for (const [k, v] of Object.entries(fields)) f.set(k, v); f.append('document', new Blob([PNG]), 'x.png'); return f; };
const settings = (over) => adm('PUT', '/settings', { listingApproval: false, supportEmail: '', supportPhone: '', ...over });
async function visited(owner, guest, listingId) {
  await call('POST', '/api/visits', { listingId, kind: 'visit', visitAt: new Date(Date.now() + 3600_000).toISOString() }, guest);
  const v = (await call('GET', '/api/visits', null, owner)).data.items.find((i) => i.student.id === guest.id);
  await call('PATCH', `/api/visits/${v.id}`, { action: 'accept' }, owner);
  await db.query('UPDATE room_visit_requests SET visit_at = NOW() - INTERVAL 1 HOUR WHERE id = ?', [v.id]);
  return v.id;
}

test('admin routes are closed to students, and admin-only routes to moderators', async () => {
  const s = await newStudent();
  for (const url of ['/dashboard', '/students', '/listings', '/reports', '/verifications', '/settings', '/audit', '/team']) {
    assert.equal((await adm('GET', url, null, s)).status, 403, url);
    assert.equal((await adm('GET', url, null, {})).status, 401, url);
  }
  assert.equal((await adm('POST', '/team', { fullName: 'Student', email: s.input.email, role: 'admin' })).status, 409, 'a student account is never turned into an admin');
  assert.equal((await adm('POST', '/team', { fullName: 'Mohan Mod', email: 'mod@example.com', role: 'moderator' })).status, 201);
  const token = /#([a-f0-9]{64})/.exec(outbox.findLast((m) => m.to === 'mod@example.com').text)[1];
  assert.equal((await call('POST', '/api/auth/reset-password', { token, password: 'modpass123' })).status, 200);
  const login = await call('POST', '/api/auth/login', { identifier: 'mod@example.com', password: 'modpass123' });
  const mod = { token: login.data.accessToken };
  assert.equal((await adm('GET', '/reports', null, mod)).status, 200);
  for (const url of ['/settings', '/team', '/audit', '/faq', '/lists/cities']) assert.equal((await adm('GET', url, null, mod)).status, 403, url);
  assert.equal((await adm('DELETE', `/students/${s.id}`, null, mod)).status, 403);
  assert.equal((await call('GET', '/api/listings', null, admin)).status, 403, 'admins do not use the student side');
  assert.equal((await adm('PATCH', `/team/${admin.id}`, { active: false })).status, 400);
  assert.equal((await adm('PATCH', `/team/${login.data.user.id}`, { active: false })).status, 200);
  assert.equal((await adm('GET', '/reports', null, mod)).status, 401);
  assert.equal((await adm('PATCH', `/students/${admin.id}`, { action: 'suspend', reason: 'testing it' })).status, 404, 'staff are not reachable as students');
});

test('room approval: waits, approve, reject, resubmit', async () => {
  const [owner, guest] = [await newStudent(), await newStudent()];
  const before = await post(owner);
  assert.equal(before.status, 'active');
  await settings({ listingApproval: true });
  assert.equal((await call('GET', '/api/site/options')).data.listingApproval, true);
  const r = await post(owner, { title: 'Waiting room' });
  assert.equal(r.status, 'pending');
  assert.equal((await call('GET', `/api/listings/${r.id}`, null, guest)).status, 404);
  assert.equal((await call('PATCH', `/api/listings/${r.id}/status`, { status: 'active' }, owner)).status, 409, 'the owner cannot approve it');
  assert.equal((await adm('PATCH', `/listings/${r.id}/approve`)).status, 200);
  assert.equal((await call('GET', `/api/listings/${r.id}`, null, guest)).status, 200);
  await told(owner, 'listing_approved');
  assert.equal((await adm('PATCH', `/listings/${r.id}/approve`)).status, 409);
  assert.equal((await put(owner, r.id, { title: 'Waiting room', rent: 5500 })).data.listing.status, 'active', 'a rent change needs no new approval');
  assert.equal((await put(owner, r.id, { title: 'Other text now' })).data.listing.status, 'pending');
  assert.equal((await adm('PATCH', `/listings/${r.id}/reject`, { reason: '' })).status, 400);
  assert.equal((await adm('PATCH', `/listings/${r.id}/reject`, { reason: 'Photos are missing' })).status, 200);
  const mine = (await call('GET', '/api/listings/mine', null, owner)).data.items.find((i) => i.id === r.id);
  assert.deepEqual([mine.status, mine.reviewNote], ['rejected', 'Photos are missing']);
  assert.equal((await call('GET', `/api/listings/${r.id}`, null, guest)).status, 404);
  await settings();
  assert.equal((await put(owner, r.id, { title: 'Fixed' + ' room' })).data.listing.status, 'pending', 'a rejected room always comes back for checking');
  assert.ok((await adm('GET', '/audit')).data.items.some((a) => a.action === 'listing.reject'));
});

test('room verification: private document, badge, and losing it when the place changes', async () => {
  const [owner, other] = [await newStudent(), await newStudent()];
  const r = await post(owner, { title: 'Verify this one' });
  const ask = (s) => call('POST', '/api/verification', photo({ kind: 'listing', listingId: r.id }), s);
  assert.equal((await ask(other)).status, 404);
  const files = () => readdirSync(privateDir).length;
  const start = files();
  assert.deepEqual((await Promise.all([ask(owner), ask(owner)])).map((x) => x.status).sort(), [201, 409]);
  assert.equal(files(), start + 1);
  const v = (await adm('GET', '/verifications?status=pending')).data.items.find((i) => i.roomId === r.id);
  const open = (s) => fetch(`${base}/api/admin/verifications/${v.id}/document`, { headers: { authorization: `Bearer ${s.token}` } });
  assert.equal((await open(owner)).status, 403);
  const doc = await open(admin);
  assert.deepEqual([doc.status, doc.headers.get('cache-control')], [200, 'private, no-store']);
  assert.equal((await adm('PATCH', `/verifications/${v.id}`, { status: 'rejected' })).status, 400, 'a reason is needed');
  assert.equal((await adm('PATCH', `/verifications/${v.id}`, { status: 'approved' })).status, 200);
  assert.equal(files(), start, 'the document is deleted after the decision');
  assert.equal((await adm('PATCH', `/verifications/${v.id}`, { status: 'approved' })).status, 409);
  const seen = async () => (await call('GET', `/api/listings/${r.id}`, null, other)).data.listing.verified;
  assert.equal(await seen(), true);
  assert.ok((await call('GET', '/api/listings?verified=1', null, other)).data.items.every((i) => i.verified));
  await put(owner, r.id, { title: 'Verify this one', rent: 4000 });
  assert.equal(await seen(), true);
  await put(owner, r.id, { title: 'Verify this one', street: 'Another lane' });
  assert.equal(await seen(), false);
});

test('student ID and college email', async () => {
  const [s, t] = [await newStudent(), await newStudent()];
  const send = (who, email) => call('POST', '/api/verification/college-email', { email }, who);
  assert.equal((await send(s, 'me@gmail.com')).status, 400);
  assert.equal((await send(s, 'me@notac.in')).status, 400);
  assert.equal((await send(s, 'me@coep.ac.in')).status, 200);
  const code = lastCode('me@coep.ac.in');
  assert.equal((await call('POST', '/api/auth/verify-email', { code }, await newStudent({ verified: false }))).status, 400, 'a college code does not verify another account');
  assert.equal((await call('POST', '/api/verification/college-email/confirm', { code }, s)).data.user.collegeEmailVerified, true);
  assert.equal((await send(t, 'me@coep.ac.in')).status, 409);
  await call('POST', '/api/verification', photo({ kind: 'student_id' }), s);
  const v = (await adm('GET', '/verifications?status=pending')).data.items.find((i) => i.userId === s.id);
  await adm('PATCH', `/verifications/${v.id}`, { status: 'approved' });
  const me = async () => (await call('GET', '/api/students/profile', null, s)).data.user;
  assert.equal((await me()).idVerified, true);
  const { acceptTerms, password, email, ...profile } = s.input;
  const save = (over) => call('PUT', '/api/students/profile', { ...profile, showProfile: true, ...over }, s);
  await save({ about: 'Hello' });
  assert.equal((await me()).idVerified, true);
  await save({ fullName: 'Someone Else' });
  assert.deepEqual([(await me()).idVerified, (await me()).collegeEmailVerified], [false, true]);
  await save({ fullName: 'Someone Else', college: 'Another College' });
  assert.equal((await me()).collegeEmailVerified, false);
});

test('reports: only what the student can see, one open per target, admin decision', async () => {
  const [owner, guest, outsider] = [await newStudent(), await newStudent(), await newStudent()];
  const r = await post(owner, { title: 'Too good to be true' });
  const report = (s, type, id, over) => call('POST', '/api/reports', { type, id, reason: 'fake', ...over }, s);
  assert.equal((await report(owner, 'listing', r.id)).status, 404, 'not your own room');
  assert.equal((await report(guest, 'listing', r.id, { reason: 'other' })).status, 400);
  assert.deepEqual((await Promise.all([report(guest, 'listing', r.id), report(guest, 'listing', r.id)])).map((x) => x.status).sort(), [201, 409]);
  const { conversationId } = (await call('POST', '/api/chat/conversations', { listingId: r.id }, guest)).data;
  const form = new FormData(); form.set('conversationId', conversationId); form.set('body', 'Pay me now'); form.append('image', new Blob([PNG]), 'x.png');
  const { message } = (await call('POST', '/api/chat/messages', form, owner)).data;
  assert.equal((await report(outsider, 'message', message.id)).status, 404);
  assert.equal((await report(guest, 'message', message.id, { reason: 'fraud' })).status, 201);
  const items = (await adm('GET', '/reports?status=open')).data.items;
  const forRoom = items.find((i) => i.type === 'listing' && i.target.roomId === r.id);
  const forMessage = items.find((i) => i.type === 'message');
  assert.deepEqual([forMessage.target.title, forMessage.target.userId, forMessage.target.hasImage], ['Pay me now', owner.id, true]);
  const image = await fetch(`${base}/api/admin/reports/${forMessage.id}/photo`, { headers: { authorization: `Bearer ${admin.token}` } });
  assert.equal(image.status, 200);
  assert.equal((await adm('GET', `/reports/${forRoom.id}/photo`)).status, 404);
  assert.deepEqual((await adm('GET', '/listings?check=1')).data.items.find((i) => i.id === r.id).flags, ['reported']);
  assert.equal((await adm('PATCH', `/reports/${forRoom.id}`, { status: 'resolved', note: 'Taken down' })).status, 200);
  await told(guest, 'report');
  assert.equal((await report(guest, 'listing', r.id)).status, 201, 'can be reported again later');
  assert.equal((await adm('PATCH', `/reports/${forRoom.id}`, { status: 'open' })).status, 409);
  assert.equal((await adm('GET', `/students/${owner.id}`)).data.reports.length, 3);
});

test('reviews: only after a visit that took place, shown after approval', async () => {
  const [owner, guest, stranger] = [await newStudent(), await newStudent(), await newStudent()];
  const r = await post(owner, { title: 'Reviewed room' });
  const write = (s, type, id, rating = 4) => call('POST', '/api/reviews', { type, id, rating, body: 'Clean and as described.' }, s);
  assert.equal((await write(owner, 'listing', r.id)).status, 403);
  const visitId = await visited(owner, guest, r.id);
  assert.equal((await write(guest, 'listing', r.id)).status, 403, 'the visit is not marked as done yet');
  assert.equal((await call('PATCH', `/api/visits/${visitId}`, { action: 'complete' }, guest)).status, 200, 'the visitor can record the visit too');
  assert.equal((await write(stranger, 'listing', r.id)).status, 403);
  assert.equal((await write(guest, 'listing', r.id, 6)).status, 400);
  assert.equal((await write(guest, 'listing', r.id)).status, 201);
  assert.equal((await write(guest, 'listing', r.id)).status, 409);
  assert.equal((await write(owner, 'user', guest.id, 5)).status, 201);
  const shown = async (s, type, id) => (await call('GET', `/api/reviews?type=${type}&id=${id}`, null, s)).data;
  assert.deepEqual((await shown(stranger, 'listing', r.id)).items, []);
  const pending = (await adm('GET', '/reviews?status=pending')).data.items;
  for (const p of pending) await adm('PATCH', `/reviews/${p.id}`, { status: 'approved' });
  const after = await shown(stranger, 'listing', r.id);
  assert.deepEqual([after.rating, after.items.length, after.canReview], [{ count: 1, average: 4 }, 1, false]);
  assert.equal((await call('GET', `/api/students/${guest.id}`, null, stranger)).data.student.rating.average, 5);
  assert.equal((await call('POST', '/api/reports', { type: 'review', id: after.items[0].id, reason: 'abuse' }, owner)).status, 201);
  await adm('PATCH', `/reviews/${after.items[0].id}`, { status: 'rejected', note: 'Not about the room' });
  assert.equal((await shown(stranger, 'listing', r.id)).rating.count, 0);
  const mine = (await call('GET', '/api/reviews/mine', null, guest)).data.items[0];
  assert.deepEqual([mine.status, mine.note], ['rejected', 'Not about the room']);
  assert.equal((await call('DELETE', `/api/reviews/${mine.id}`, null, stranger)).status, 404);
  assert.equal((await call('DELETE', `/api/reviews/${mine.id}`, null, guest)).status, 200);
});

test('students: search, suspend with reason, activate, delete', async () => {
  const s = await newStudent({ fullName: 'Zubin Unique' });
  const r = await post(s, { title: 'Room of Zubin' });
  assert.equal((await adm('GET', '/students?q=zubin')).data.items[0].id, s.id);
  assert.equal((await adm('GET', '/students?q=%25')).data.total, 0, 'wildcards are escaped');
  assert.equal((await adm('PATCH', `/students/${s.id}`, { action: 'suspend' })).status, 400);
  assert.equal((await adm('PATCH', `/students/${s.id}`, { action: 'suspend', reason: 'Posted a fake room' })).status, 200);
  assert.equal((await call('GET', '/api/students/profile', null, s)).status, 401, 'takes effect at once');
  const login = () => call('POST', '/api/auth/login', { identifier: s.input.email, password: 'secret123' });
  assert.match((await login()).error.message, /Posted a fake room/);
  assert.equal((await call('GET', `/api/listings/${r.id}`, null, await newStudent())).status, 404);
  await adm('PATCH', `/students/${s.id}`, { action: 'activate' });
  assert.equal((await login()).status, 200);
  assert.equal((await adm('DELETE', `/students/${s.id}`)).status, 200);
  assert.equal((await login()).status, 401);
  assert.equal((await db.one('SELECT email FROM users WHERE id = ?', [s.id])).email, null);
});

test('lists: typed names can be approved, merged and deleted only when unused', async () => {
  const s = await newStudent({ city: 'Poona', college: 'Coep Puna' });
  const r = await post(s, { city: 'Poona', area: 'Kothrud' });
  await post(await newStudent(), { city: 'Pune', area: 'Kothrud' });
  const find = async (kind, q) => (await adm('GET', `/lists/${kind}?q=${q}`)).data.items[0];
  const [wrong, right] = [await find('cities', 'Poona'), await find('cities', 'Pune')];
  assert.deepEqual([wrong.curated, right.curated], [0, 1]);
  assert.equal((await adm('DELETE', `/lists/cities/${wrong.id}`)).status, 409);
  assert.equal((await adm('PUT', `/lists/cities/${wrong.id}`, { name: 'Pune' })).status, 409);
  assert.equal((await adm('POST', `/lists/cities/${wrong.id}/merge`, { into: right.id })).status, 200);
  const l = (await call('GET', `/api/listings/${r.id}`, null, s)).data.listing;
  assert.deepEqual([l.city, l.area], ['Pune', 'Kothrud']);
  assert.equal((await call('GET', '/api/students/profile', null, s)).data.user.city, 'Pune');
  assert.equal((await adm('GET', '/lists/users')).status, 404);
  assert.equal((await adm('POST', '/lists/categories', { name: 'Studio' })).status, 201);
  assert.ok((await call('GET', '/api/site/options')).data.categories.some((c) => c.slug === 'studio'));
  const college = await find('colleges', 'Coep%20Puna');
  await adm('PUT', `/lists/colleges/${college.id}`, { name: 'Coep Puna', emailDomain: '@coep.example.org' });
  assert.equal((await call('POST', '/api/verification/college-email', { email: 'a@mit.ac.in' }, s)).status, 400, 'the domain set by the admin wins');
  assert.equal((await call('POST', '/api/verification/college-email', { email: 'a@coep.example.org' }, s)).status, 200);
});

test('announcements, questions, messages and dashboard', async () => {
  const s = await newStudent();
  await adm('POST', '/announcements', { title: 'Server work tonight', body: 'The site is closed from 1 to 2 am.' });
  const draft = (await adm('GET', '/announcements')).data.items[0];
  assert.equal((await notes(s)).length, 0);
  assert.equal((await adm('POST', `/announcements/${draft.id}/publish`)).status, 200);
  assert.equal((await adm('POST', `/announcements/${draft.id}/publish`)).status, 409, 'sent once');
  assert.equal((await notes(s))[0].title, 'Server work tonight');
  await adm('POST', '/faq', { question: 'A hidden question?', answer: 'Not shown.', isActive: false });
  assert.ok(!(await call('GET', '/api/site/home')).data.faq.some((f) => f.question === 'A hidden question?'));
  await call('POST', '/api/site/contact', { name: 'Ravi', email: 'r@example.com', message: 'Please help me with login' });
  const before = (await adm('GET', '/dashboard')).data;
  const [m] = (await adm('GET', '/messages?status=new')).data.items;
  await adm('PATCH', `/messages/${m.id}`, { status: 'answered' });
  const d = (await adm('GET', '/dashboard')).data;
  assert.equal(d.messages, before.messages - 1);
  const { total } = await db.one("SELECT COUNT(*) AS total FROM users WHERE role = 'student' AND status <> 'deleted'");
  assert.equal(d.students.total, total);
  assert.equal(d.registrations.length, 12);
  assert.equal(d.registrations.at(-1).count, (await db.one("SELECT COUNT(*) AS n FROM users WHERE role = 'student'")).n);
  assert.ok(d.rooms.active > 0);
  assert.equal((await adm('GET', '/activity?kind=roommates')).status, 200);
  assert.equal((await adm('GET', '/activity')).data.items[0].status, 'completed');
});
