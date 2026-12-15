import { env } from './config/env.js';
import { pool } from './config/db.js';
import { pendingMigrations } from './config/migrations.js';
import { app } from './app.js';
import { startReminders } from './services/reminders.js';
import { attachSockets } from './sockets/index.js';

try {
  const pending = await pendingMigrations(pool);
  if (pending.length) throw new Error(`The database needs updating (${pending.map((p) => p.name).join(', ')}). Run: npm run migrate`);
} catch (err) {
  console.error(err.code ? `Cannot use the database (${err.code}). Check server/.env, then run: npm run migrate` : err.message);
  process.exit(1);
}

const server = app.listen(env.port, (err) => {
  if (err) throw err;
  console.log(`RoomVacancy24 API: http://localhost:${env.port}`);
  if (!env.smtp) console.log('SMTP is not set up. OTP codes and reset links are printed here.');
});

const io = attachSockets(server);
startReminders();

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => io.close(() => pool.end().then(() => process.exit(0))));
