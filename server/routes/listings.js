import { Router } from 'express';
import { normalise, record, validate, view } from '../listings.js';
import { showEnds } from '../payments.js';
import { search, today } from '../search.js';
import { imageType, receiveImages, removeImages, storeImages } from '../uploads.js';
import { requireRole, requireUser, text } from '../http.js';

const notFound = (res) => res.status(404).json({ error: 'Listing not found' });

export function listingRoutes({ db, uploadDir }) {
  const router = Router();
  const find = (id) => db.prepare('SELECT * FROM listings WHERE id=?').get(id);
  const views = (rows, user) => rows.map((row) => view(db, row, user));
  const lister = requireRole('lister', 'Only lister accounts can manage listings');
  const visitor = requireRole('visitor', 'Only visitor accounts can save listings');

  router.get('/listings', (req, res) => {
    const { rows, ...paging } = search(db, req.query);
    res.json({ items: views(rows, req.user), ...paging });
  });

  router.get('/my/listings', requireUser, (req, res) => {
    const rows = db
      .prepare('SELECT * FROM listings WHERE user_id=? ORDER BY id DESC')
      .all(req.user.id);
    res.json({ items: views(rows, req.user) });
  });

  router.get('/listings/:id', (req, res) => {
    const row = find(req.params.id);
    if (!row || (!(row.paid_until > Date.now()) && row.user_id !== req.user?.id))
      return notFound(res);
    res.json({ listing: view(db, row, req.user) });
  });

  function save(req, res) {
    const old = req.params.id && find(req.params.id);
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

    const id = storeImages(uploadDir, files, (added) => {
      const json = JSON.stringify(record(kind, data));
      const images = JSON.stringify(files.length ? added : oldImages);
      if (old) {
        // A live show follows its event date. An expired one must be paid for again.
        const paidUntil =
          kind === 'show' && old.paid_until > Date.now() ? showEnds(data.date) : old.paid_until;
        db.prepare('UPDATE listings SET data=?,images=?,paid_until=? WHERE id=?').run(
          json,
          images,
          paidUntil,
          old.id,
        );
        return old.id;
      }
      return db
        .prepare('INSERT INTO listings (user_id,kind,data,images) VALUES (?,?,?,?)')
        .run(req.user.id, kind, json, images).lastInsertRowid;
    });
    if (files.length) removeImages(uploadDir, oldImages);
    res.json({ listing: view(db, find(id), req.user) });
  }
  router.post('/listings', requireUser, lister, receiveImages, save);
  router.put('/listings/:id', requireUser, lister, receiveImages, save);

  router.delete('/listings/:id', requireUser, (req, res) => {
    const row = find(req.params.id);
    if (!row || row.user_id !== req.user.id) return notFound(res);
    db.prepare('DELETE FROM listings WHERE id=?').run(row.id);
    db.prepare('DELETE FROM saved WHERE listing_id=?').run(row.id);
    removeImages(uploadDir, JSON.parse(row.images));
    res.json({ ok: true });
  });

  router.get('/saved', requireUser, visitor, (req, res) => {
    const rows = db
      .prepare(
        'SELECT listings.* FROM listings JOIN saved ON listings.id=saved.listing_id WHERE saved.user_id=? AND paid_until>? ORDER BY listings.id DESC',
      )
      .all(req.user.id, Date.now());
    res.json({ items: views(rows, req.user) });
  });

  router.put('/saved/:id', requireUser, visitor, (req, res) => {
    const row = find(req.params.id);
    if (!row || !(row.paid_until > Date.now())) return notFound(res);
    db.prepare('INSERT OR IGNORE INTO saved VALUES (?,?)').run(req.user.id, row.id);
    res.json({ ok: true });
  });

  router.delete('/saved/:id', requireUser, visitor, (req, res) => {
    db.prepare('DELETE FROM saved WHERE user_id=? AND listing_id=?').run(
      req.user.id,
      req.params.id,
    );
    res.json({ ok: true });
  });
  return router;
}
