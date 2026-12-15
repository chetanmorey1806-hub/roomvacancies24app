import { migrate } from '../config/migrations.js';

try {
  await migrate();
} catch (err) {
  const help = {
    ECONNREFUSED: 'MySQL is not running at the DB_HOST and DB_PORT in server/.env.',
    ER_ACCESS_DENIED_ERROR: 'MySQL refused the login. Check DB_USER and DB_PASSWORD in server/.env.',
    ER_DBACCESS_DENIED_ERROR: 'This MySQL user cannot use the database. See "MySQL setup" in README.md.',
  }[err.code];
  console.error(help ?? err);
  process.exitCode = 1;
}
