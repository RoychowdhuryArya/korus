import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';
export function equalSignature(actual, expected) {
  const a = Buffer.from(actual || ''),
    b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
export const sign = (secret, value) => createHmac('sha256', secret).update(value).digest('hex');
export const orderId = () => `demo_${randomBytes(16).toString('hex')}`;
/** A paid show stays live until the end of its event date in India. */
export const showEnds = (date) => Date.parse(`${date}T23:59:59+05:30`);

export function markPaid(db, order, days, paymentId = null) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const fresh = db.prepare('SELECT * FROM orders WHERE id=?').get(order.id);
    if (!fresh.paid) {
      const now = Date.now();
      const listing = db.prepare('SELECT * FROM listings WHERE id=?').get(fresh.listing_id);
      if (listing) {
        const until =
          listing.kind === 'show'
            ? showEnds(JSON.parse(listing.data).date)
            : Math.max(listing.paid_until ?? 0, now) + days * 86400000;
        db.prepare('UPDATE listings SET paid_until=? WHERE id=?').run(until, listing.id);
      }
      db.prepare('UPDATE orders SET paid=1, payment_id=?, paid_at=? WHERE id=?').run(
        paymentId,
        now,
        fresh.id,
      );
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
