import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { start, PNG, JPG, WEBP } from './helpers.js';

test('required fields, bad values and image counts', async (t) => {
  const { call, signup, form, uploadDir } = await start(t);
  const token = await signup();
  const post = async (body) => {
    const result = await call('POST', '/api/listings', { token, body });
    assert.equal(result.status, 400);
    return result.body.fields;
  };
  const blank = { name: '', contact: '', category: '', location: '' };
  for (const [kind, keys] of [
    ['show', ['name', 'organization', 'date', 'location', 'map_url', 'contact', 'category']],
    ['space', ['name', 'location', 'contact', 'category', 'area_sqft']],
    ['artist', ['name', 'contact', 'category']],
  ]) {
    const empty = Object.fromEntries(keys.map((key) => [key, '']));
    const fields = await post(form(kind, { ...blank, ...empty }));
    for (const key of keys) assert.equal(fields[key], 'Required', `${kind}.${key}`);
  }
  for (const [kind, count] of [
    ['show', 0],
    ['show', 3],
    ['space', 3],
    ['space', 6],
    ['artist', 2],
  ])
    assert.ok((await post(form(kind, {}, Array(count).fill(PNG)))).images, `${kind} ${count}`);
  assert.ok((await post(form('show', { date: '2026-02-31' }))).date);
  assert.ok((await post(form('show', { time: '7pm' }))).time);
  assert.ok((await post(form('artist', { name: 'x'.repeat(201) }))).name);
  assert.ok((await post(form('space', { area_sqft: '-4' }))).area_sqft);
  assert.ok((await post(form('show', { map_url: 'javascript:alert(1)' }))).map_url);
  assert.ok((await post(form('show', { ticket: 'javascript:alert(1)' }))).ticket);
  assert.ok((await post(form('artist', {}, [Buffer.from('<svg onload=alert(1)>')]))).images);
  assert.deepEqual(readdirSync(uploadDir), []);
});

test('uploads get typed names, are replaced on edit and removed if the write fails', async (t) => {
  const { app, base, call, signup, form, create, uploadDir } = await start(t);
  const token = await signup();
  const made = await create(token, 'show', {}, [PNG, JPG]);
  assert.match(made.images[0], /\.png$/);
  assert.match(made.images[1], /\.jpg$/);
  const file = await fetch(base + made.images[0]);
  assert.equal(file.headers.get('x-content-type-options'), 'nosniff');
  await file.arrayBuffer();
  const path = `/api/listings/${made.id}`;
  const kept = await call('PUT', path, { token, body: form('show', { name: 'Renamed' }, []) });
  assert.deepEqual(kept.body.listing.images, made.images);
  const replaced = await call('PUT', path, { token, body: form('show', {}, [WEBP]) });
  assert.match(replaced.body.listing.images[0], /\.webp$/);
  assert.equal(readdirSync(uploadDir).length, 1);

  await app.locals.db.run(
    "CREATE TRIGGER fail BEFORE UPDATE ON listings BEGIN SELECT RAISE(ABORT,'no'); END",
  );
  t.mock.method(console, 'error', () => {});
  const before = readdirSync(uploadDir);
  assert.equal((await call('PUT', path, { token, body: form('show') })).status, 500);
  assert.deepEqual(readdirSync(uploadDir), before);

  assert.equal((await call('DELETE', path, { token })).status, 200);
  assert.deepEqual(readdirSync(uploadDir), []);
});
