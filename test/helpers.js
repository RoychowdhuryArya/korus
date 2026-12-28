// Shared setup for the *.test.js files; defines no tests itself.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/app.js';

export const PNG = Buffer.from('89504e470d0a1a0a00000000', 'hex');
export const JPG = Buffer.from('ffd8ffe000104a46', 'hex');
export const WEBP = Buffer.from('RIFF0000WEBPVP8 ');

export const samples = {
  show: {
    name: 'Play',
    organization: 'Group',
    date: '2099-05-01',
    time: '18:30',
    location: 'Kolkata',
    map_url: 'https://maps.example.test/',
    contact: '00000 00001',
    category: 'theater',
  },
  space: {
    name: 'Room',
    location: 'Howrah',
    contact: '00000 00002',
    category: 'gallery',
    area_sqft: '500',
  },
  artist: { name: 'Person', contact: '00000 00003', category: 'music' },
};
const imageCount = { show: 1, space: 4, artist: 0 };

export async function start(t, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'korus-'));
  const uploadDir = join(dir, 'uploads');
  const dbPath = join(dir, 'test.db');
  // KORUS_TEST_LIBSQL=1 runs the same tests through the client used with Turso.
  const dbClient = process.env.KORUS_TEST_LIBSQL
    ? (await import('@libsql/client')).createClient({ url: 'file:' + dbPath.replaceAll('\\', '/') })
    : undefined;
  const app = await createApp({ dbPath, dbClient, uploadDir, env });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    app.locals.db.close();
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch (error) {
      // On Windows the libsql driver keeps its file open until the process ends.
      if (!dbClient) throw error;
    }
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  async function call(method, path, { token, json, body, headers = {} } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(json !== undefined ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: json !== undefined ? JSON.stringify(json) : body,
    });
    return { status: response.status, body: await response.json() };
  }
  let users = 0;
  async function signup(role = 'lister') {
    const email = `${role}${++users}@example.test`;
    const { body } = await call('POST', '/api/auth/signup', {
      json: { email, password: 'password1', name: role, role, client: 'app' },
    });
    return body.token;
  }
  function form(kind, values = {}, images = Array(imageCount[kind]).fill(PNG)) {
    const data = new FormData();
    for (const [key, value] of Object.entries({ kind, ...samples[kind], ...values }))
      data.set(key, value);
    for (const image of images) data.append('images', new Blob([image]), 'image.png');
    return data;
  }
  async function create(token, kind, values, images) {
    const result = await call('POST', '/api/listings', { token, body: form(kind, values, images) });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    return result.body.listing;
  }
  async function order(token, id) {
    return (await call('POST', '/api/payments/order', { token, json: { listing_id: id } })).body;
  }
  async function pay(token, id) {
    const { order_id } = await order(token, id);
    return call('POST', '/api/payments/verify', { token, json: { order_id, demo: true } });
  }
  return { app, base, dir, uploadDir, call, signup, form, create, order, pay };
}
