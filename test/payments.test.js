import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { start } from './helpers.js';

const hmac = (secret, value) => createHmac('sha256', secret).update(value).digest('hex');
const keys = {
  RAZORPAY_KEY_ID: 'rzp_test_id',
  RAZORPAY_KEY_SECRET: 'test-secret',
  RAZORPAY_WEBHOOK_SECRET: 'hook-secret',
};

function stubRazorpay(t) {
  const real = globalThis.fetch;
  let count = 0;
  t.mock.method(globalThis, 'fetch', (url, options) =>
    String(url).startsWith('https://api.razorpay.com/')
      ? Promise.resolve(Response.json({ id: `order_${++count}` }))
      : real(url, options),
  );
}

test('demo payment extends once per order and records it', async (t) => {
  const { app, call, signup, create, order } = await start(t);
  const token = await signup();
  const { id } = await create(token, 'artist');
  const { order_id, amount, mode } = await order(token, id);
  assert.deepEqual([amount, mode], [29900, 'demo']);
  const verify = () =>
    call('POST', '/api/payments/verify', { token, json: { order_id, demo: true } });
  const first = (await verify()).body.listing;
  assert.equal(first.status, 'live');
  assert.equal((await verify()).body.listing.paid_until, first.paid_until);
  const row = await app.locals.db.get('SELECT * FROM orders WHERE id=?', [order_id]);
  assert.equal(row.amount, 29900);
  assert.ok(row.created_at && row.paid_at);
});

test("another user's order is refused", async (t) => {
  const { call, signup, create, order } = await start(t);
  const owner = await signup();
  const { id } = await create(owner, 'artist');
  const { order_id } = await order(owner, id);
  const result = await call('POST', '/api/payments/verify', {
    token: await signup(),
    json: { order_id, demo: true },
  });
  assert.equal(result.status, 404);
});

test('razorpay signatures and webhook', async (t) => {
  stubRazorpay(t);
  const { app, call, signup, create, order } = await start(t, keys);
  const token = await signup();
  const { id } = await create(token, 'artist');
  const { order_id } = await order(token, id);
  const verify = (json) => call('POST', '/api/payments/verify', { token, json });
  assert.equal((await verify({ order_id, demo: true })).status, 400);
  const body = { razorpay_order_id: order_id, razorpay_payment_id: 'pay_1' };
  assert.equal((await verify({ ...body, razorpay_signature: 'bad' })).status, 400);
  const good = await verify({
    ...body,
    razorpay_signature: hmac(keys.RAZORPAY_KEY_SECRET, `${order_id}|pay_1`),
  });
  assert.equal(good.body.listing.status, 'live');

  const second = await order(token, id);
  const event = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: 'pay_2', order_id: second.order_id } } },
  });
  const hook = (signature) =>
    call('POST', '/api/payments/webhook', {
      body: event,
      headers: { 'content-type': 'application/json', 'x-razorpay-signature': signature },
    });
  const paidUntil = async () =>
    (await app.locals.db.get('SELECT paid_until FROM listings WHERE id=?', [id])).paid_until;
  const before = await paidUntil();
  assert.equal((await hook('bad')).status, 400);
  assert.equal((await hook(hmac(keys.RAZORPAY_WEBHOOK_SECRET, event))).status, 200);
  assert.equal(await paidUntil(), before + 30 * 86400000);
  await hook(hmac(keys.RAZORPAY_WEBHOOK_SECRET, event));
  assert.equal(await paidUntil(), before + 30 * 86400000);
  assert.equal(
    (await app.locals.db.get('SELECT payment_id FROM orders WHERE id=?', [second.order_id]))
      .payment_id,
    'pay_2',
  );
});

test('production without keys refuses payment', async (t) => {
  const { call, signup, create } = await start(t, { NODE_ENV: 'production' });
  const token = await signup();
  const { id } = await create(token, 'artist');
  assert.equal((await call('GET', '/api/config')).body.payment_mode, 'unavailable');
  assert.equal(
    (await call('POST', '/api/payments/order', { token, json: { listing_id: id } })).status,
    503,
  );
  const verify = await call('POST', '/api/payments/verify', {
    token,
    json: { order_id: 'x', demo: true },
  });
  assert.equal(verify.status, 404);
});

test('a paid show is live until its event date', async (t) => {
  const { app, call, signup, form, create, order, pay } = await start(t);
  const token = await signup();
  const { id } = await create(token, 'show');
  const ends = (date) => new Date(`${date}T23:59:59+05:30`).toISOString();
  assert.equal((await pay(token, id)).body.listing.paid_until, ends('2099-05-01'));
  assert.match((await order(token, id)).error, /already paid/);

  const edit = (date) =>
    call('PUT', `/api/listings/${id}`, { token, body: form('show', { date }, []) });
  assert.equal((await edit('2099-06-01')).body.listing.paid_until, ends('2099-06-01'));
  assert.ok((await edit('2020-01-01')).body.fields.date);

  // Once the event is over, a new date needs a new payment.
  await app.locals.db.run(
    "UPDATE listings SET data=json_set(data,'$.date','2020-01-01'), paid_until=1 WHERE id=?",
    [id],
  );
  assert.match((await order(token, id)).error, /date has passed/);
  assert.equal((await edit('2099-07-01')).body.listing.status, 'expired');
  assert.equal((await pay(token, id)).body.listing.paid_until, ends('2099-07-01'));
});
