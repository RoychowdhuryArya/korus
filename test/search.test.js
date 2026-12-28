import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers.js';

test('each filter, ordering, past shows, wildcards and paging', async (t) => {
  const { app, call, signup, create } = await start(t);
  const token = await signup();
  await create(token, 'show', {
    name: 'Late 100% Show',
    date: '2099-07-01',
    category: 'music',
    ticket: 'https://tickets.example.test/x',
  });
  await create(token, 'show', {
    name: 'Early_Show',
    organization: 'Troupe',
    location: 'Howrah',
    contact: '99999',
    date: '2099-06-01',
  });
  // New shows cannot have a past date, so age this one in the database.
  const old = await create(token, 'show', { name: 'Old Show' });
  await app.locals.db.run(
    "UPDATE listings SET data=json_set(data,'$.date','2000-01-01') WHERE id=?",
    [old.id],
  );
  await create(token, 'space', { area_sqft: '500' });
  await create(token, 'space', {
    name: 'Big Room',
    area_sqft: '2000',
    category: 'rehearsal_space',
  });
  await app.locals.db.run('UPDATE listings SET paid_until=?', [Date.now() + 86400000]);
  const names = async (query) =>
    (await call('GET', `/api/listings?${new URLSearchParams(query)}`)).body.items.map(
      (item) => item.name,
    );
  const show = (query) => names({ kind: 'show', ...query });

  assert.deepEqual(await show({}), ['Early_Show', 'Late 100% Show']);
  assert.deepEqual(await names({ kind: 'space' }), ['Big Room', 'Room']);
  for (const [query, expected] of [
    [{ q: 'troupe' }, 'Early_Show'],
    [{ name: 'late' }, 'Late 100% Show'],
    [{ organization: 'Troupe' }, 'Early_Show'],
    [{ location: 'howrah' }, 'Early_Show'],
    [{ contact: '999' }, 'Early_Show'],
    [{ ticket: 'tickets.example' }, 'Late 100% Show'],
    [{ category: 'music' }, 'Late 100% Show'],
    [{ from: '2099-06-15' }, 'Late 100% Show'],
    [{ to: '2050-01-01' }, 'Old Show'],
    [{ q: '%' }, 'Late 100% Show'],
    [{ name: '_' }, 'Early_Show'],
  ])
    assert.deepEqual(await show(query), [expected], JSON.stringify(query));
  assert.deepEqual(await show({ category: 'mus' }), []);
  assert.deepEqual(await show({ name: "' OR 1=1 --" }), []);
  assert.deepEqual(await names({ kind: 'space', min_area: '1000' }), ['Big Room']);
  assert.deepEqual(await names({ kind: 'space', max_area: '1000' }), ['Room']);

  await app.locals.db.run(
    'INSERT INTO listings (user_id,kind,data,images,paid_until) SELECT user_id,kind,data,images,paid_until FROM listings, (WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<30) SELECT i FROM n) WHERE id=4',
  );
  const { body } = await call('GET', '/api/listings?kind=space&page=2');
  assert.deepEqual([body.total, body.page, body.pages, body.items.length], [32, 2, 2, 8]);
});
