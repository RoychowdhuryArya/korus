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

/** Marks an order paid and extends its listing. Repeating it for the same order does nothing. */
export async function markPaid(db, order, days, paymentId = null) {
  const now = Date.now();
  await db.batch([
    [
      `UPDATE listings SET paid_until = CASE kind
         WHEN 'show' THEN unixepoch(json_extract(data,'$.date') || 'T23:59:59+05:30') * 1000
         ELSE max(coalesce(paid_until,0),?) + ? END
       WHERE id = (SELECT listing_id FROM orders WHERE id=? AND paid=0)`,
      [now, days * 86400000, order.id],
    ],
    [
      'UPDATE orders SET paid=1, payment_id=?, paid_at=? WHERE id=? AND paid=0',
      [paymentId, now, order.id],
    ],
  ]);
}
