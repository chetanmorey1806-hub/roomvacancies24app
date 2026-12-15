// Makes the first admin account. Usage: npm run admin (from the project folder)
import { createInterface } from 'node:readline/promises';
import { pool } from '../config/db.js';
import { createAdmin } from '../services/admins.js';
import { hashPassword } from '../controllers/auth.controller.js';
import { parse } from '../middleware/validate.js';
import { resetPassword, teamMember } from '../utils/schemas.js';

const rl = createInterface({ input: process.stdin, output: process.stdout });
try {
  const { fullName, email } = parse(teamMember, { fullName: await rl.question('Admin name: '), email: await rl.question('Admin email (not a student account): '), role: 'admin' });
  const { password } = parse(resetPassword.pick({ password: true }), { password: await rl.question('Password (8+ characters, a letter and a number; visible while typing): ') });
  await createAdmin({ fullName, email, hash: await hashPassword(password) });
  console.log(`Done. Log in on the website as ${email}.`);
} catch (err) {
  console.error(err.code === 'ER_DUP_ENTRY' ? 'This email already has an account. Use a different one.' : err.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await pool.end();
}
