import { Router } from 'express';
import { sign, equalSignature, orderId, markPaid } from '../payments.js';
import { today } from '../search.js';
import { view } from '../listings.js';
import { requireBody, requireUser, text } from '../http.js';

export function webhook({ db, env, days }) {
  return async (req, res) => {
    const reject = (error) => res.status(400).json({ error });
    if (!env.RAZORPAY_WEBHOOK_SECRET) return reject('Webhooks are not configured');
    if (
      !Buffer.isBuffer(req.body) ||
      !equalSignature(req.get('x-razorpay-signature'), sign(env.RAZORPAY_WEBHOOK_SECRET, req.body))
    )
      return reject('Webhook signature does not match');
    let event;
    try {
      event = JSON.parse(req.body);
    } catch {
      return reject('Webhook body is not valid JSON');
    }
    if (['payment.captured', 'order.paid'].includes(event?.event)) {
      const payment = event.payload?.payment?.entity;
      const id = text(payment?.order_id) || text(event.payload?.order?.entity?.id);
      const order = await db.get('SELECT * FROM orders WHERE id=?', [id]);
      if (order) await markPaid(db, order, days, text(payment?.id) || null);
    }
    res.json({ ok: true });
  };
}

export function paymentRoutes({ db, env, days, fees, mode }) {
  const router = Router();

  router.post('/payments/order', requireUser, requireBody, async (req, res) => {
    const row = await db.get('SELECT * FROM listings WHERE id=? AND user_id=?', [
      Number(req.body.listing_id) || 0,
      req.user.id,
    ]);
    if (!row) return res.status(404).json({ error: 'Listing not found' });
    if (mode === 'unavailable')
      return res
        .status(503)
        .json({ error: 'Payments are not set up yet. Please try again later.' });
    if (row.kind === 'show') {
      if (row.paid_until > Date.now())
        return res
          .status(409)
          .json({ error: 'This show is already paid for until its event date' });
      if (JSON.parse(row.data).date < today())
        return res
          .status(400)
          .json({ error: 'The event date has passed. Edit the date before paying.' });
    }
    let id = orderId();
    const amount = fees[row.kind] * 100;
    if (mode === 'razorpay') {
      try {
        const response = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization:
              'Basic ' +
              Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64'),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ amount, currency: 'INR' }),
          signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) throw Error(`Razorpay returned ${response.status}`);
        id = (await response.json()).id;
        if (typeof id !== 'string') throw Error('Razorpay returned no order id');
      } catch (error) {
        console.error(error.message);
        return res
          .status(502)
          .json({ error: 'Could not reach the payment provider. Please try again.' });
      }
    }
    await db.run(
      'INSERT INTO orders (id,user_id,listing_id,amount,created_at) VALUES (?,?,?,?,?)',
      [id, req.user.id, row.id, amount, Date.now()],
    );
    res.json({
      order_id: id,
      amount,
      currency: 'INR',
      mode,
      key_id: mode === 'razorpay' ? env.RAZORPAY_KEY_ID : null,
    });
  });

  router.post('/payments/verify', requireUser, requireBody, async (req, res) => {
    const demo = req.body.demo === true;
    const orderKey = text(demo ? req.body.order_id : req.body.razorpay_order_id);
    const paymentId = text(req.body.razorpay_payment_id);
    const order = await db.get('SELECT * FROM orders WHERE id=? AND user_id=?', [
      orderKey,
      req.user.id,
    ]);
    if (!order) return res.status(404).json({ error: 'Payment order not found' });
    const valid = demo
      ? mode === 'demo'
      : mode === 'razorpay' &&
        paymentId &&
        equalSignature(
          text(req.body.razorpay_signature),
          sign(env.RAZORPAY_KEY_SECRET, `${orderKey}|${paymentId}`),
        );
    if (!valid) return res.status(400).json({ error: 'Payment could not be verified' });
    await markPaid(db, order, days, demo ? null : paymentId);
    const row = await db.get('SELECT * FROM listings WHERE id=?', [order.listing_id]);
    if (!row) return res.status(404).json({ error: 'This listing has been deleted' });
    res.json({ listing: view(row, req.user) });
  });
  return router;
}
