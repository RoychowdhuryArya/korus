import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const dataDir = (env = process.env) => env.KORUS_DATA_DIR || join(root, 'data');

// AUTOINCREMENT: ids are never reused, so old links, saves and orders cannot point at new rows.
const schema = `
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE, password TEXT, salt TEXT, role TEXT, name TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER, expires INTEGER);
CREATE TABLE IF NOT EXISTS listings (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, kind TEXT, data TEXT, images TEXT, paid_until INTEGER);
CREATE TABLE IF NOT EXISTS saved (user_id INTEGER, listing_id INTEGER, PRIMARY KEY(user_id, listing_id));
CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, user_id INTEGER, listing_id INTEGER, amount INTEGER, payment_id TEXT, paid INTEGER DEFAULT 0, created_at INTEGER, paid_at INTEGER);`;

export function openDb(path = join(dataDir(), 'korus.db')) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
  db.exec(schema);
  return db;
}
