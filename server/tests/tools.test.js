import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { call, db, newStudent, room, roomForm, stop } from './setup.js';
import { sameTotal, splitEqually } from '../utils/split.js';

const { sendReminders } = await import('../services/reminders.js');
after(stop);
const post = async (s, over) => (await call('POST', '/api/listings', roomForm(room(over)), s)).data.listing.id;
const mates = (a, b) => db.query("INSERT INTO roommate_requests (sender_id, receiver_id, status) VALUES (?, ?, 'accepted')", [a.id, b.id]);
const until = async (check) => { for (let i = 0; i < 40; i++) { const v = await check(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } throw new Error('Timed out'); };
const notes = async (s) => (await call('GET', '/api/notifications', null, s)).data.items;
const day = (n) => new Date(Date.now() + 330 * 60_000 + n * 86_400_000).toISOString().slice(0, 10);

test('equal shares always add up to the total', () => {
  assert.deepEqual(splitEqually(100, 3), [33.34, 33.33, 33.33]);
  for (const [amount, n] of [[0.01, 3], [999.99, 7], [12345.67, 4], [1, 1], [8.1, 3]]) assert.ok(sameTotal(amount, splitEqually(amount, n)), `${amount}/${n}`);
});

test('expenses: who can be added, shares, payment, balance, settle', async () => {
  const [a, b, c] = [await newStudent(), await newStudent(), await newStudent()];
  const add = (s, over) => call('POST', '/api/expenses', { title: 'Wi-Fi bill', category: 'wifi', amount: 1000, spentOn: day(0), paidBy: s.id, participants: [{ userId: a.id }, { userId: b.id }], ...over }, s);
  const get = async (s, q = '') => (await call('GET', `/api/expenses${q}`, null, s)).data;
  assert.equal((await add(a)).status, 403, 'not roommates yet');
  await mates(a, b);
  assert.deepEqual((await get(a)).roommates.map((r) => r.id), [b.id]);
  assert.equal((await add(a)).status, 201);
  assert.equal((await add(a, { participants: [{ userId: a.id }, { userId: c.id }] })).status, 403);
  assert.equal((await add(a, { split: 'custom', participants: [{ userId: a.id, share: 400 }, { userId: b.id, share: 500 }] })).status, 400);
  assert.equal((await add(a, { amount: 10.001 })).status, 400);
  assert.equal((await add(b, { title: 'Milk', category: 'grocery', amount: 300, split: 'custom', participants: [{ userId: a.id, share: 200 }, { userId: b.id, share: 100 }] })).status, 201);
  assert.deepEqual([(await get(a)).balances[0].amount, (await get(b)).balances[0].amount], [300, -300]);
  assert.deepEqual((await get(a)).summary, { total: 1300, myShare: 700, iPaid: 1000, byCategory: [{ category: 'wifi', amount: 500 }, { category: 'grocery', amount: 200 }] });
  assert.equal((await get(a, '?month=2020-01')).items.length, 0);
  assert.equal((await get(c)).items.length, 0);
  const wifi = (await get(a)).items.find((e) => e.category === 'wifi');
  const paid = (s, userId, value = true) => call('PATCH', `/api/expenses/${wifi.id}/paid`, { userId, paid: value }, s);
  assert.equal((await paid(c, b.id)).status, 404);
  assert.equal((await paid(b, a.id)).status, 403);
  assert.equal((await paid(b, b.id)).status, 200);
  assert.equal((await get(a)).balances[0].amount, -200);
  const edit = (s, over) => call('PUT', `/api/expenses/${wifi.id}`, { title: 'Wi-Fi bill', category: 'wifi', amount: 1000, spentOn: day(0), paidBy: a.id, participants: [{ userId: a.id }, { userId: b.id }], ...over }, s);
  assert.equal((await edit(b)).status, 403);
  await edit(a, { title: 'Internet' });
  const share = async () => (await get(a)).items.find((e) => e.id === wifi.id).shares.find((s) => s.id === b.id);
  assert.equal((await share()).paid, true, 'a new name keeps the payment');
  await edit(a, { amount: 1200 });
  assert.equal((await share()).paid, false, 'a new amount opens it again');
  assert.equal((await call('POST', '/api/expenses/settle', { userId: b.id }, a)).status, 200);
  assert.deepEqual((await get(a)).balances, []);
  assert.equal((await call('POST', '/api/expenses/settle', { userId: b.id }, a)).status, 409);
  assert.equal((await call('DELETE', `/api/expenses/${wifi.id}`, null, b)).status, 403);
  assert.equal((await call('DELETE', `/api/expenses/${wifi.id}`, null, a)).status, 200);
  assert.equal((await get(b)).items.length, 1);
});

test('reminders go out once, for shares due and rooms that end', async () => {
  const [a, b] = [await newStudent(), await newStudent()];
  await mates(a, b);
  const make = (title, dueOn) => call('POST', '/api/expenses', { title, category: 'rent', amount: 8000, spentOn: day(0), dueOn, paidBy: a.id, participants: [{ userId: a.id }, { userId: b.id }] }, a);
  await make('Rent soon', day(1));
  await make('Rent later', day(9));
  const id = await post(a, { title: 'Ends tomorrow', expiresAt: day(1) });
  await sendReminders();
  await sendReminders();
  assert.equal((await notes(b)).filter((n) => /is due|was due/.test(n.title)).length, 1);
  const ending = (await notes(a)).filter((n) => n.type === 'listing_expiry');
  assert.deepEqual(ending.map((n) => n.link), [`/rooms/${id}/edit`]);
});

test('favorite lists, recent rooms and compare stay private to the student', async () => {
  const [owner, s, other] = [await newStudent(), await newStudent(), await newStudent()];
  const [one, two] = [await post(owner, { title: 'Compare one' }), await post(owner, { title: 'Compare two', rent: 7000 })];
  for (const id of [one, two]) await call('POST', '/api/favorites', { listingId: id }, s);
  const { id } = (await call('POST', '/api/favorites/lists', { name: 'Near college' }, s)).data;
  assert.equal((await call('POST', '/api/favorites/lists', { name: 'near college' }, s)).status, 409);
  assert.equal((await call('PATCH', `/api/favorites/${one}`, { listId: id }, s)).status, 200);
  await call('POST', '/api/favorites', { listingId: one }, other);
  assert.equal((await call('PATCH', `/api/favorites/${one}`, { listId: id }, other)).status, 404);
  const saved = (await call('GET', '/api/favorites', null, s)).data.items;
  assert.deepEqual(saved.map((r) => [r.title, r.listId]).sort(), [['Compare one', id], ['Compare two', null]]);
  await call('DELETE', `/api/favorites/lists/${id}`, null, other);
  assert.equal((await call('GET', '/api/favorites/lists', null, s)).data.items[0].rooms, 1);
  await call('DELETE', `/api/favorites/lists/${id}`, null, s);
  assert.equal((await call('GET', '/api/favorites', null, s)).data.items.length, 2, 'the rooms stay saved');
  await call('GET', `/api/listings/${two}`, null, s);
  const recent = (await call('GET', '/api/listings/recent', null, s)).data.items;
  assert.ok(recent.some((r) => r.id === two));
  assert.deepEqual((await call('GET', `/api/listings/compare?ids=${one},${two},NOPE`, null, s)).data.items.map((r) => r.rent), [5000, 7000]);
  assert.equal((await call('GET', '/api/listings/compare?ids=a,b,c,d,e', null, s)).status, 400);
  await call('DELETE', '/api/listings/recent', null, s);
  assert.equal((await call('GET', '/api/listings/recent', null, s)).data.items.length, 0);
});

test('budget and checklist', async () => {
  const [s, other] = [await newStudent(), await newStudent()];
  assert.equal((await call('GET', '/api/tools/budget', null, s)).data.budget, null);
  for (const rent of [5000, 5500]) await call('PUT', '/api/tools/budget', { moneyIn: 10000, rent, food: '' }, s);
  assert.deepEqual((await call('GET', '/api/tools/budget', null, s)).data.budget, { moneyIn: 10000, rent: 5500, food: 0, travel: 0, bills: 0, study: 0, other: 0 });
  await Promise.all([1, 2].map(() => call('POST', '/api/tools/checklist/start', null, s)));
  const items = async () => (await call('GET', '/api/tools/checklist', null, s)).data.items;
  const list = await items();
  assert.equal(new Set(list.map((i) => i.body)).size, list.length);
  await call('PATCH', `/api/tools/checklist/${list[0].id}`, { done: true }, other);
  assert.equal((await items())[0].done, 0);
  await call('PATCH', `/api/tools/checklist/${list[0].id}`, { done: true }, s);
  assert.equal((await items())[0].done, 1);
});

test('community: post, reply, block, report, delete', async () => {
  const [a, b, c] = [await newStudent(), await newStudent(), await newStudent()];
  const { id } = (await call('POST', '/api/tools/community', { body: 'Which mess is good near COEP?', city: 'Pune' }, a)).data;
  assert.equal((await call('POST', `/api/tools/community/${id}`, { body: 'Try the one at the gate.' }, b)).status, 201);
  await until(async () => (await notes(a)).some((n) => n.type === 'community'));
  const open = (s) => call('GET', `/api/tools/community/${id}`, null, s);
  const replyId = (await open(c)).data.replies[0].id;
  assert.equal((await call('POST', `/api/tools/community/${replyId}`, { body: 'Nested' }, c)).status, 404, 'no replies to replies');
  assert.equal((await call('POST', '/api/reports', { type: 'post', id: replyId, reason: 'abuse' }, a)).status, 201);
  await call('POST', '/api/students/blocks', { userId: b.id }, c);
  assert.equal((await open(c)).data.replies.length, 0);
  assert.equal((await call('DELETE', `/api/tools/community/${id}`, null, b)).status, 404);
  assert.equal((await call('DELETE', `/api/tools/community/${id}`, null, a)).status, 200);
  assert.equal((await open(b)).status, 404);
});
