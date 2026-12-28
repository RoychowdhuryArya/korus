import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers.js';

test('role enforcement and ownership', async (t) => {
  const { call, signup, create, form } = await start(t);
  const owner = await signup();
  const other = await signup();
  const visitor = await signup('visitor');
  assert.equal((await call('POST', '/api/listings', { body: form('artist') })).status, 401);
  assert.equal(
    (await call('POST', '/api/listings', { token: visitor, body: form('artist') })).status,
    403,
  );
  assert.equal((await call('GET', '/api/saved', { token: owner })).status, 403);
  const { id } = await create(owner, 'artist');
  assert.equal(
    (await call('PUT', `/api/listings/${id}`, { token: other, body: form('artist') })).status,
    404,
  );
  assert.equal((await call('DELETE', `/api/listings/${id}`, { token: other })).status, 404);
  assert.equal(
    (await call('POST', '/api/payments/order', { token: other, json: { listing_id: id } })).status,
    404,
  );
  assert.equal((await call('GET', '/api/my/listings', { token: other })).body.items.length, 0);
});

test('drafts stay private; live listings are public without owner details; ids are not reused', async (t) => {
  const { call, signup, create, pay } = await start(t);
  const owner = await signup();
  const visitor = await signup('visitor');
  const { id, status } = await create(owner, 'artist');
  assert.equal(status, 'draft');
  assert.equal((await call('GET', `/api/listings/${id}`)).status, 404);
  assert.equal((await call('GET', `/api/listings/${id}`, { token: owner })).status, 200);
  assert.equal((await call('GET', '/api/listings')).body.total, 0);
  assert.equal((await call('PUT', `/api/saved/${id}`, { token: visitor })).status, 404);
  await pay(owner, id);
  const { listing } = (await call('GET', `/api/listings/${id}`)).body;
  for (const key of ['user_id', 'email', 'owned', 'paid_until']) assert.ok(!(key in listing), key);
  assert.equal((await call('PUT', `/api/saved/${id}`, { token: visitor })).status, 200);
  assert.equal((await call('GET', '/api/saved', { token: visitor })).body.items[0].saved, true);
  assert.equal((await call('DELETE', `/api/listings/${id}`, { token: owner })).status, 200);
  const next = await create(owner, 'artist');
  assert.ok(next.id > id);
});

test('signup errors, duplicate email, malformed and missing JSON, cross-origin', async (t) => {
  const { call } = await start(t);
  const bad = await call('POST', '/api/auth/signup', {
    json: { email: ['a@b.co'], password: 'x', role: 'admin' },
  });
  assert.equal(bad.status, 400);
  assert.deepEqual(Object.keys(bad.body.fields).sort(), ['email', 'name', 'password', 'role']);
  const account = { email: 'a@example.test', password: 'password1', name: 'A', role: 'visitor' };
  const ok = await call('POST', '/api/auth/signup', { json: account });
  assert.equal(ok.status, 200);
  assert.ok(!ok.body.token);
  assert.equal((await call('POST', '/api/auth/signup', { json: account })).status, 409);
  assert.equal(
    (await call('POST', '/api/auth/login', { json: { ...account, password: 'wrong-one' } })).status,
    401,
  );
  for (const path of ['/api/auth/signup', '/api/auth/login']) {
    const broken = await call('POST', path, {
      body: '{oops',
      headers: { 'content-type': 'application/json' },
    });
    assert.equal(broken.status, 400);
    assert.equal((await call('POST', path)).status, 400);
  }
  const foreign = await call('POST', '/api/auth/login', {
    json: account,
    headers: { origin: 'https://evil.example' },
  });
  assert.equal(foreign.status, 403);
});
