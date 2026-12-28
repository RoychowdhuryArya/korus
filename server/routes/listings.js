import { Router } from 'express';
import { normalise, record, validate, view } from '../listings.js';
import { showEnds } from '../payments.js';
import { search, today } from '../search.js';
import { imageType, receiveImages, storeImages } from '../uploads.js';
import { requireRole, requireUser, text } from '../http.js';

const notFound = (res) => res.status(404).json({ error: 'Listing not found' });

export function listingRoutes({ db, storage }) {
  const router = Router();
  const find = (id) => db.get('SELECT * FROM listings WHERE id=?', [id]);
  async function views(rows, user) {
    const saved =
      user?.role === 'visitor' && rows.length
        ? await db.all('SELECT listing_id FROM saved WHERE user_id=?', [user.id])
        : [];
    const savedIds = new Set(saved.map((row) => row.listing_id));
    return rows.map((row) => view(row, user, savedIds));
  }
  const lister = requireRole('lister', 'Only lister accounts can manage listings');
  const visitor = requireRole('visitor', 'Only visitor accounts can save listings');

  router.get('/listings', async (req, res) => {
    const { rows, ...paging } = await search(db, req.query);
    res.json({ items: await views(rows, req.user), ...paging });
  });

  router.get('/my/listings', requireUser, async (req, res) => {
    const rows = await db.all('SELECT * FROM listings WHERE user_id=? ORDER BY id DESC', [
      req.user.id,
    ]);
    res.json({ items: await views(rows, req.user) });
  });

  router.get('/listings/:id', async (req, res) => {
    const row = await find(req.params.id);
    if (!row || (!(row.paid_until > Date.now()) && row.user_id !== req.user?.id))
      return notFound(res);
    res.json({ listing: (await views([row], req.user))[0] });
  });

  async function save(req, res) {
    const old = req.params.id && (await find(req.params.id));
    if (req.params.id && (!old || old.user_id !== req.user.id)) return notFound(res);
    const files = req.files || [];
    const oldImages = old ? JSON.parse(old.images) : [];
    const kind = old?.kind || text(req.body?.kind);
    const data = normalise(req.body);
    const fields = validate(kind, data, files.length || oldImages.length);
    if (files.some((file) => !imageType(file.buffer)))
      fields.images = 'Use JPEG, PNG or WebP images';
    const oldDate = old && JSON.parse(old.data).date;
    if (kind === 'show' && !fields.date && data.date !== oldDate && data.date < today())
      fields.date = 'Choose today or a later date';
    if (Object.keys(fields).length)
      return res.status(400).json({ error: 'Please check the fields', fields });

    const id = await storeImages(storage, files, async (added) => {
      const json = JSON.stringify(record(kind, data));
      const images = JSON.stringify(files.length ? added : oldImages);
      if (old) {
        // A live show follows its event date. An expired one must be paid for again.
        const paidUntil =
          kind === 'show' && old.paid_until > Date.now() ? showEnds(data.date) : old.paid_until;
        await db.run('UPDATE listings SET data=?,images=?,paid_until=? WHERE id=?', [
          json,
          images,
          paidUntil,
          old.id,
        ]);
        return old.id;
      }
      return db.run('INSERT INTO listings (user_id,kind,data,images) VALUES (?,?,?,?)', [
        req.user.id,
        kind,
        json,
        images,
      ]);
    });
    if (files.length) await storage.remove(oldImages);
    res.json({ listing: view(await find(id), req.user) });
  }
  router.post('/listings', requireUser, lister, receiveImages, save);
  router.put('/listings/:id', requireUser, lister, receiveImages, save);

  router.delete('/listings/:id', requireUser, async (req, res) => {
    const row = await find(req.params.id);
    if (!row || row.user_id !== req.user.id) return notFound(res);
    await db.batch([
      ['DELETE FROM listings WHERE id=?', [row.id]],
      ['DELETE FROM saved WHERE listing_id=?', [row.id]],
    ]);
    await storage.remove(JSON.parse(row.images));
    res.json({ ok: true });
  });

  router.get('/saved', requireUser, visitor, async (req, res) => {
    const rows = await db.all(
      'SELECT listings.* FROM listings JOIN saved ON listings.id=saved.listing_id WHERE saved.user_id=? AND paid_until>? ORDER BY listings.id DESC',
      [req.user.id, Date.now()],
    );
    res.json({ items: await views(rows, req.user) });
  });

  router.put('/saved/:id', requireUser, visitor, async (req, res) => {
    const row = await find(req.params.id);
    if (!row || !(row.paid_until > Date.now())) return notFound(res);
    await db.run('INSERT OR IGNORE INTO saved VALUES (?,?)', [req.user.id, row.id]);
    res.json({ ok: true });
  });

  router.delete('/saved/:id', requireUser, visitor, async (req, res) => {
    await db.run('DELETE FROM saved WHERE user_id=? AND listing_id=?', [
      req.user.id,
      req.params.id,
    ]);
    res.json({ ok: true });
  });
  return router;
}
