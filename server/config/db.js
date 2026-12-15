import mysql from 'mysql2/promise';
import { env } from './env.js';

export const pool = mysql.createPool({
  ...env.db,
  charset: 'utf8mb4',
  timezone: 'Z',
  dateStrings: ['DATE'],
  decimalNumbers: true,
  connectionLimit: 10,
});
// Keep database times in UTC whatever the MySQL server's own setting is.
pool.on('connection', (c) => c.query("SET time_zone = '+00:00'"));

export const query = async (sql, params = [], conn = pool) => (await conn.query(sql, params))[0];
export const one = async (sql, params, conn) => (await query(sql, params, conn))[0] ?? null;

export async function transaction(work) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
