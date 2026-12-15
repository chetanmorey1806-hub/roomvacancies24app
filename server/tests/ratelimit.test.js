import assert from 'node:assert/strict';
import { after, test } from 'node:test';
process.env.TEST_RATE_LIMIT = '1';
const { call, newStudent, stop } = await import('./setup.js');
after(stop);

test('failed logins lock one account, not everyone on the same Wi-Fi', async () => {
  const [a, b] = [await newStudent(), await newStudent()];
  const login = async (s, password) => (await call('POST', '/api/auth/login', { identifier: s.input.email, password })).status;
  for (let i = 0; i < 10; i++) assert.equal(await login(a, 'wrong'), 401);
  assert.equal(await login(a, 'secret123'), 429);
  assert.equal(await login(b, 'secret123'), 200);
});
