import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { after, test } from 'node:test';
import { io } from 'socket.io-client';
import { base, call, db, newStudent, outbox, PNG, privateDir, room, roomForm, stop } from './setup.js';
import { compare } from '../services/matching.js';

const sockets = [];
after(async () => { for (const s of sockets) s.disconnect(); await stop(); });
const connect = (token) => new Promise((resolve, reject) => {
  const s = io(base, { auth: { token }, transports: ['websocket'], reconnection: false });
  sockets.push(s);
  s.on('connect', () => resolve(s));
  s.on('connect_error', reject);
});
const next = (socket, event) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`No "${event}" event`)), 3000);
  socket.once(event, (data) => { clearTimeout(timer); resolve(data); });
});
const prefer = (s, over = {}) => call('PUT', '/api/roommates/preferences', { city: 'Pune', area: 'Kothrud', monthlyBudget: 5000, food: 'veg', smoking: 'no', sleepSchedule: 'early', hobbies: 'Cricket, chess', ...over }, s);
const post = async (s, over) => (await call('POST', '/api/listings', roomForm(room(over)), s)).data.listing.id;
const soon = (hours) => new Date(Date.now() + hours * 3600_000).toISOString();
const notes = async (s) => (await call('GET', '/api/notifications', null, s)).data.items;
const until = async (check) => { for (let i = 0; i < 40; i++) { const v = await check(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } throw new Error('Timed out'); };

test('compatibility uses only shared answers', () => {
  const me = { budget: 5000, food: 'veg', smoking: 'no', sleep: 'early', hobbies: 'Chess, cricket' };
  assert.equal(compare(me, { ...me }).score, 100);
  assert.deepEqual(compare(me, { ...me, hobbies: 'cricket' }).commonInterests, ['cricket']);
  assert.equal(compare(me, { budget: 5000, food: 'veg' }).score, null);
  const mixed = compare(me, { ...me, food: 'nonveg', area: 'Baner' });
  assert.equal(mixed.score, 75); // 45 of 60 points; area is ignored because only one student gave it
  assert.deepEqual(mixed.differences, ['Different food habits']);
});

test('recommendations respect city, gender, privacy and blocks', async () => {
  const me = await newStudent({ city: 'Nagpur' });
  assert.equal((await call('GET', '/api/roommates/recommendations', null, me)).data.needsPreferences, true);
  await prefer(me, { city: 'Nagpur', genderPreference: 'male' });
  const [good, far, girl, picky, off] = await Promise.all([newStudent(), newStudent(), newStudent({ gender: 'female' }), newStudent(), newStudent()]);
  await prefer(good, { city: 'Nagpur' });
  await prefer(far, { city: 'Nashik' });
  await prefer(girl, { city: 'Nagpur' });
  await prefer(picky, { city: 'Nagpur', genderPreference: 'female' });
  await prefer(off, { city: 'Nagpur', isActive: false });
  const ids = async () => (await call('GET', '/api/roommates/recommendations', null, me)).data.items.map((i) => i.id);
  assert.deepEqual(await ids(), [good.id]);
  const [item] = (await call('GET', '/api/roommates/recommendations', null, me)).data.items;
  assert.equal(item.match.score, 100);
  for (const key of ['email', 'mobile', 'dateOfBirth']) assert.equal(key in item, false);
  await call('POST', '/api/students/blocks', { userId: me.id }, good);
  assert.deepEqual(await ids(), []);
  assert.equal((await call('GET', `/api/students/${good.id}`, null, me)).status, 404);
  await call('DELETE', `/api/students/blocks/${me.id}`, null, good);
  assert.deepEqual(await ids(), [good.id]);
});

test('roommate requests: one open per pair, only the receiver accepts', async () => {
  const [a, b, c] = [await newStudent(), await newStudent(), await newStudent()];
  await prefer(a); await prefer(b);
  const ask = (from, to) => call('POST', '/api/roommates/requests', { userId: to.id, message: 'Hi' }, from);
  assert.equal((await ask(a, c)).status, 404, 'c is not looking');
  const both = await Promise.all([ask(a, b), ask(b, a), ask(a, b)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409, 409]);
  const mine = (await call('GET', '/api/roommates/requests', null, a)).data.items[0];
  const [sender, receiver] = mine.sentByMe ? [a, b] : [b, a];
  const answer = (who, status) => call('PATCH', `/api/roommates/requests/${mine.id}`, { status }, who);
  assert.equal((await answer(c, 'accepted')).status, 404);
  assert.equal((await answer(sender, 'accepted')).status, 409);
  assert.equal((await call('POST', '/api/chat/conversations', { userId: receiver.id }, sender)).status, 403, 'no chat before acceptance');
  assert.equal((await answer(receiver, 'accepted')).status, 200);
  assert.equal((await answer(receiver, 'rejected')).status, 409);
  assert.equal((await call('POST', '/api/chat/conversations', { userId: receiver.id }, sender)).status, 201);
  assert.ok((await notes(sender)).some((n) => n.type === 'roommate_accepted'));
  assert.ok(outbox.some((m) => m.to === sender.input.email && m.subject.includes('accepted')));
});

test('chat: live messages, typing, read receipts, privacy, images, blocks', async () => {
  const [owner, guest, outsider] = [await newStudent(), await newStudent(), await newStudent()];
  const listingId = await post(owner);
  const { conversationId: id } = (await call('POST', '/api/chat/conversations', { listingId }, guest)).data;
  assert.equal((await call('POST', '/api/chat/conversations', { listingId }, guest)).data.conversationId, id);
  assert.equal((await call('GET', '/api/chat/conversations', null, owner)).data.items.length, 0, 'an empty chat is not shown');
  const send = (who, body) => call('POST', '/api/chat/messages', { conversationId: id, body }, who);

  assert.equal((await send(guest, 'Hello')).status, 201); // owner is offline
  await send(guest, 'Still free?');
  assert.equal((await notes(owner)).filter((n) => n.type === 'message').length, 1, 'one notification per unread chat');
  assert.equal((await call('GET', '/api/notifications/summary', null, owner)).data.chats, 1);

  await assert.rejects(connect('bad-token'), /UNAUTHENTICATED/);
  const [so, sg, sx] = [await connect(owner.token), await connect(guest.token), await connect(outsider.token)];
  let leaked = false;
  sx.onAny((event) => { if (['message', 'typing', 'read', 'presence'].includes(event)) leaked = true; });
  const read = next(sg, 'read');
  await call('PATCH', `/api/chat/${id}/read`, null, owner);
  assert.equal((await read).conversationId, id);
  assert.equal((await call('GET', '/api/notifications/summary', null, owner)).data.chats, 0);
  const typing = next(so, 'typing');
  sg.emit('typing', id);
  sx.emit('typing', id);
  assert.deepEqual(await typing, { conversationId: id });
  const live = next(sg, 'message');
  await send(owner, 'Yes <b>it is</b>');
  assert.equal((await live).body, 'Yes <b>it is</b>');

  const form = new FormData();
  form.set('conversationId', String(id));
  form.append('image', new Blob([PNG]), 'x.png');
  const photo = (await call('POST', '/api/chat/messages', form, guest)).data.message;
  const getImage = (who) => fetch(`${base}/api/chat/images/${photo.id}`, { headers: { authorization: `Bearer ${who.token}` } });
  assert.equal((await getImage(owner)).headers.get('content-type'), 'image/png');
  assert.equal((await getImage(outsider)).status, 404);
  assert.equal((await fetch(`${base}/uploads/${readdirSync(privateDir)[0]}`)).status, 404);

  assert.equal((await call('GET', `/api/chat/${id}/messages`, null, outsider)).status, 404);
  assert.equal((await send(outsider, 'x')).status, 404);
  assert.equal((await call('PATCH', `/api/chat/${id}/read`, null, outsider)).status, 404);
  assert.equal((await call('GET', `/api/chat/${id}/messages`, null, guest)).data.messages.length, 4);

  await call('POST', '/api/students/blocks', { userId: guest.id }, owner);
  assert.equal((await send(guest, 'x')).status, 403);
  assert.equal((await send(owner, 'x')).status, 403);
  assert.equal((await call('GET', `/api/listings/${listingId}`, null, guest)).status, 404);
  assert.equal((await call('GET', '/api/listings', null, guest)).data.items.some((i) => i.id === listingId), false);
  assert.equal(leaked, false);

  const gone = next(sg, 'disconnect');
  await call('DELETE', '/api/students/account', { password: 'secret123' }, guest);
  await gone;
  assert.equal(readdirSync(privateDir).length, 0, 'chat photos are deleted with the account');
  const left = (await call('GET', `/api/chat/${id}/messages`, null, owner)).data;
  assert.equal(left.conversation.partner.name, 'Deleted student');
  assert.equal(left.messages.filter((m) => m.deleted && m.body === '').length, 3);
});

test('visit requests: full path and permissions', async () => {
  const [owner, guest, other] = [await newStudent(), await newStudent(), await newStudent()];
  const listingId = await post(owner);
  const ask = (who, over = {}) => call('POST', '/api/visits', { listingId, kind: 'visit', visitAt: soon(24), message: 'Evening?', ...over }, who);
  assert.equal((await ask(owner)).status, 400);
  assert.equal((await ask(guest, { visitAt: soon(-1) })).error.field, 'visitAt');
  assert.equal((await ask(guest, { visitAt: null })).error.field, 'visitAt');
  const twice = await Promise.all([ask(guest), ask(guest)]);
  assert.deepEqual(twice.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await call('GET', `/api/listings/${listingId}`, null, guest)).data.listing.request.status, 'pending');
  const get = async (who) => (await call('GET', '/api/visits', null, who)).data.items[0];
  const { id } = await get(owner);
  const act = async (who, action, visitAt) => (await call('PATCH', `/api/visits/${id}`, { action, visitAt }, who)).status;
  assert.equal(await act(other, 'accept'), 404);
  assert.equal(await act(guest, 'accept'), 403);
  assert.equal(await act(owner, 'suggest'), 400);
  assert.equal(await act(owner, 'suggest', soon(48)), 200);
  assert.equal(await act(owner, 'accept'), 409, 'owner must wait for the student');
  assert.equal(await act(guest, 'accept_time'), 200);
  const agreed = await get(guest);
  assert.equal(agreed.status, 'visit_scheduled');
  assert.ok(new Date(agreed.visitAt) > new Date(soon(47)));
  assert.equal(await act(owner, 'complete'), 409, 'visit is still ahead');
  await db.query('UPDATE room_visit_requests SET visit_at = NOW() - INTERVAL 1 HOUR WHERE id = ?', [id]);
  assert.equal(await act(owner, 'complete'), 200);
  assert.equal(await act(owner, 'select'), 200);
  assert.equal((await get(guest)).selected, true);
  assert.equal(await act(guest, 'cancel'), 409);
  assert.equal((await ask(guest, { kind: 'interest', visitAt: null })).status, 201, 'a new request is fine after the old one is done');
  assert.ok((await notes(guest)).length >= 2);
  await call('DELETE', `/api/listings/${listingId}`, null, owner);
  assert.equal((await get(guest)).status, 'cancelled');
});

test('notifications: new room, rent change, filled, read, delete, email setting', async () => {
  const [owner, guest, poor] = [await newStudent(), await newStudent(), await newStudent()];
  await prefer(guest, { city: 'Latur', monthlyBudget: 6000 });
  await prefer(poor, { city: 'Latur', monthlyBudget: 2000 });
  const listingId = await post(owner, { city: 'Latur', area: 'Ausa Road' });
  const has = (s, text) => until(async () => (await notes(s)).find((n) => n.title.includes(text)));
  await has(guest, 'New room in Ausa Road');
  assert.equal((await notes(poor)).length, 0);
  await call('POST', '/api/favorites', { listingId }, guest);
  await call('PUT', `/api/listings/${listingId}`, roomForm(room({ city: 'Latur', area: 'Ausa Road', rent: 4500 })), owner);
  await has(guest, 'Rent changed');
  assert.equal((await call('PUT', '/api/notifications/settings', { email: false }, guest)).status, 200);
  const sent = outbox.filter((m) => m.to === guest.input.email).length;
  await call('PATCH', `/api/listings/${listingId}/status`, { status: 'filled' }, owner);
  const note = await has(guest, 'is filled');
  assert.equal(outbox.filter((m) => m.to === guest.input.email).length, sent);
  await call('PATCH', `/api/notifications/${note.id}/read`, null, owner); // someone else's: no effect
  assert.equal((await call('GET', '/api/notifications/summary', null, guest)).data.notifications, 3);
  await call('PATCH', '/api/notifications/read-all', null, guest);
  assert.equal((await call('GET', '/api/notifications/summary', null, guest)).data.notifications, 0);
  await call('DELETE', `/api/notifications/${note.id}`, null, guest);
  assert.equal((await notes(guest)).length, 2);
});
