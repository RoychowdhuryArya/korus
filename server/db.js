import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const dataDir = (env = process.env) => env.KORUS_DATA_DIR || join(root, 'data');

// AUTOINCREMENT: ids are never reused, so old links, saves and orders cannot point at new rows.
const schema = [
  "CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE, password TEXT, salt TEXT, role TEXT, name TEXT NOT NULL DEFAULT '')",
  'CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER, expires INTEGER)',
  'CREATE TABLE IF NOT EXISTS listings (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, kind TEXT, data TEXT, images TEXT, paid_until INTEGER)',
  'CREATE TABLE IF NOT EXISTS saved (user_id INTEGER, listing_id INTEGER, PRIMARY KEY(user_id, listing_id))',
  'CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, user_id INTEGER, listing_id INTEGER, amount INTEGER, payment_id TEXT, paid INTEGER DEFAULT 0, created_at INTEGER, paid_at INTEGER)',
];

/*
 * Both adapters expose the same async interface:
 * get, all, run (returns the inserted id) and batch ([sql, args] pairs in one transaction).
 */
async function localDb(path) {
  const { DatabaseSync } = await import('node:sqlite');
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
  return {
    get: async (sql, args = []) => db.prepare(sql).get(...args),
    all: async (sql, args = []) => db.prepare(sql).all(...args),
    run: async (sql, args = []) => Number(db.prepare(sql).run(...args).lastInsertRowid),
    async batch(statements) {
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const [sql, args = []] of statements) db.prepare(sql).run(...args);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => db.close(),
  };
}

export function libsqlDb(client) {
  const execute = (sql, args = []) => client.execute({ sql, args });
  return {
    get: async (sql, args) => (await execute(sql, args)).rows[0],
    all: async (sql, args) => (await execute(sql, args)).rows,
    run: async (sql, args) => Number((await execute(sql, args)).lastInsertRowid ?? 0),
    batch: (statements) =>
      client.batch(
        statements.map(([sql, args = []]) => ({ sql, args })),
        'write',
      ),
    close: () => client.close(),
  };
}

export async function openDb({ path, env = process.env, client } = {}) {
  let db;
  if (client) db = libsqlDb(client);
  else if (env.TURSO_DATABASE_URL) {
    const { createClient } = await import('@libsql/client/web');
    db = libsqlDb(createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN }));
  } else if (env.VERCEL) {
    throw Error('Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in the Vercel project settings');
  } else db = await localDb(path ?? join(dataDir(env), 'korus.db'));
  await db.batch(schema.map((sql) => [sql]));
  return db;
}
