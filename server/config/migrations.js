import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { env } from './env.js';

const ROOT = path.resolve(import.meta.dirname, '..');

async function files() {
  const numbered = (await readdir(path.join(ROOT, 'migrations'))).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
  return [{ name: 'schema.sql', path: path.join(ROOT, 'schema.sql') }, ...numbered.map((name) => ({ name, path: path.join(ROOT, 'migrations', name) }))];
}

async function applied(conn) {
  const [tables] = await conn.query("SHOW TABLES LIKE 'schema_migrations'");
  if (!tables.length) return new Set();
  const [rows] = await conn.query('SELECT name FROM schema_migrations');
  return new Set(rows.map((r) => r.name));
}

export async function pendingMigrations(conn) {
  const done = await applied(conn);
  return (await files()).filter((f) => !done.has(f.name));
}

// Applies each file once, in order. Never drops or recreates a table.
export async function migrate(log = console.log) {
  const { database, ...server } = env.db;
  const conn = await mysql.createConnection({ ...server, multipleStatements: true, charset: 'utf8mb4' });
  try {
    const [found] = await conn.query('SHOW DATABASES WHERE `Database` = ?', [database]);
    if (!found.length) await conn.query('CREATE DATABASE ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci', [database]);
    await conn.query('USE ??', [database]);
    await conn.query('CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(100) PRIMARY KEY, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)');
    const pending = await pendingMigrations(conn);
    for (const file of pending) {
      await conn.query(await readFile(file.path, 'utf8'));
      await conn.query('INSERT INTO schema_migrations (name) VALUES (?)', [file.name]);
      log(`Applied ${file.name}`);
    }
    if (!pending.length) log('Database is up to date.');
  } finally {
    await conn.end();
  }
}
