import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { blobStorage, storeImages } from '../server/uploads.js';
import { start, PNG, JPG } from './helpers.js';

test('demo payments in production need an explicit switch, and real keys win', async (t) => {
  const { call, signup, create, pay } = await start(t, {
    NODE_ENV: 'production',
    DEMO_PAYMENTS: 'true',
  });
  const token = await signup();
  const { id } = await create(token, 'artist');
  assert.equal((await pay(token, id)).body.listing.status, 'live');
  assert.equal((await call('GET', '/api/config')).body.payment_mode, 'demo');

  const real = await start(t, {
    NODE_ENV: 'production',
    DEMO_PAYMENTS: 'true',
    RAZORPAY_KEY_ID: 'id',
    RAZORPAY_KEY_SECRET: 'secret',
  });
  assert.equal((await real.call('GET', '/api/config')).body.payment_mode, 'razorpay');
});

test('Vercel without a hosted database stops with a clear message', async () => {
  await assert.rejects(openDb({ env: { VERCEL: '1' } }), /TURSO_DATABASE_URL/);
});

test('page addresses return the app, unknown files and API paths return 404', async (t) => {
  const { base } = await start(t);
  const page = await fetch(base + '/shows');
  assert.match(page.headers.get('content-type'), /html/);
  assert.match(await page.text(), /<title>Korus/);
  for (const path of ['/missing.js', '/api/missing'])
    assert.equal((await fetch(base + path)).status, 404);
});

test('blob storage uploads public photos, cleans up on failure and leaves demo art alone', async () => {
  const calls = [];
  const storage = blobStorage(async () => ({
    put: async (path, body, options) => {
      calls.push(options);
      return { url: 'https://store.example.test/' + path };
    },
    del: async (urls) => calls.push(urls),
  }));
  const files = [{ buffer: PNG }, { buffer: JPG }];
  const urls = await storeImages(storage, files, async (stored) => stored);
  assert.match(urls[0], /^https:.*\.png$/);
  assert.deepEqual(calls[1], { access: 'public', contentType: 'image/jpeg' });
  await assert.rejects(
    storeImages(storage, files, async () => {
      throw Error('no');
    }),
  );
  assert.equal(calls.at(-1).length, 2);
  const before = calls.length;
  await storage.remove(['/demo/show-1-1.svg']);
  assert.equal(calls.length, before);
});
