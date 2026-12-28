import express from 'express';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataDir, openDb, root } from './db.js';
import { hash } from './auth.js';
import { categories } from './listings.js';
import { sessionToken } from './http.js';
import { blobStorage, diskStorage } from './uploads.js';
import { authRoutes } from './routes/auth.js';
import { listingRoutes } from './routes/listings.js';
import { paymentRoutes, webhook } from './routes/payments.js';

const publicDir = join(root, 'public');
// Read through import.meta.url so Vercel includes the file with the server code.
const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const bodyErrors = {
  'entity.parse.failed': 'The request body is not valid JSON',
  'entity.too.large': 'The request is too large',
};

export async function createApp({ dbPath, dbClient, uploadDir, env = process.env } = {}) {
  uploadDir ??= join(dataDir(env), 'uploads');
  const app = express();
  if (env.VERCEL) app.set('trust proxy', true); // Vercel sets X-Forwarded-For itself.
  const db = await openDb({ path: dbPath, env, client: dbClient });
  app.locals.db = db;
  const storage = env.VERCEL || env.BLOB_READ_WRITE_TOKEN ? blobStorage() : diskStorage(uploadDir);

  const days = Number(env.LISTING_DAYS || 30);
  const fees = {
    show: Number(env.FEE_SHOW || 499),
    space: Number(env.FEE_SPACE || 999),
    artist: Number(env.FEE_ARTIST || 299),
  };
  const mode =
    env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET
      ? 'razorpay'
      : env.NODE_ENV === 'production' && env.DEMO_PAYMENTS !== 'true'
        ? 'unavailable'
        : 'demo';
  const context = { db, env, storage, days, fees, mode };

  // Before express.json(): the signature is computed over the raw bytes.
  app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), webhook(context));
  app.use(express.json());

  app.use('/api', async (req, res, next) => {
    const origin = req.get('origin');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && origin) {
      let host;
      try {
        host = new URL(origin).host;
      } catch {}
      if (host !== req.get('host'))
        return res.status(403).json({ error: 'Requests from another site are not allowed' });
    }
    const raw = sessionToken(req);
    if (raw)
      req.user = await db.get(
        'SELECT users.id, users.role, users.email, users.name FROM sessions JOIN users ON users.id=sessions.user_id WHERE token=? AND expires>?',
        [hash(raw), Date.now()],
      );
    next();
  });

  app.get('/api/config', (req, res) =>
    res.json({
      fees,
      listing_days: days,
      categories: Object.fromEntries(
        Object.entries(categories).map(([kind, values]) => [
          kind,
          values.map((value) => ({
            value,
            label: value.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase()),
          })),
        ]),
      ),
      payment_mode: mode,
      razorpay_key_id: env.RAZORPAY_KEY_ID || null,
    }),
  );
  app.use('/api', authRoutes(context), listingRoutes(context), paymentRoutes(context));

  app.use(
    '/uploads',
    express.static(uploadDir, {
      setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
    }),
  );
  app.use(express.static(publicDir));
  app.get('/{*path}', (req, res, next) =>
    req.path.startsWith('/api/') || /[.][^/]+$/.test(req.path)
      ? next()
      : res.type('html').send(page),
  );
  app.use((req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({
      error:
        status >= 500
          ? 'Something went wrong on our side. Please try again.'
          : bodyErrors[err.type] || 'The request could not be read',
    });
  });
  return app;
}
