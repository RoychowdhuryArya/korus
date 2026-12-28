import { Router } from 'express';
import { token, hash, password, matches } from '../auth.js';
import { requireBody, sessionToken, text } from '../http.js';

const WINDOW = 60000;
const ATTEMPTS = 30;
const MAX_KEYS = 10000;

function rateLimit() {
  const hits = new Map();
  let swept = Date.now();
  return (req, res, next) => {
    const now = Date.now();
    if (now - swept > WINDOW) {
      for (const [key, times] of hits) if (times.at(-1) <= now - WINDOW) hits.delete(key);
      swept = now;
    }
    const recent = (hits.get(req.ip) || []).filter((time) => time > now - WINDOW);
    if (recent.length >= ATTEMPTS)
      return res.status(429).json({ error: 'Too many attempts. Wait a minute and try again.' });
    recent.push(now);
    if (!hits.has(req.ip) && hits.size >= MAX_KEYS) hits.delete(hits.keys().next().value);
    hits.set(req.ip, recent);
    next();
  };
}

export function authRoutes({ db, env }) {
  const router = Router();
  router.use('/auth', rateLimit());

  async function session(req, res, { id, email, name, role }) {
    const raw = token();
    const maxAge = 30 * 86400000;
    await db.run('INSERT INTO sessions VALUES (?,?,?)', [hash(raw), id, Date.now() + maxAge]);
    res.cookie('session', raw, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      maxAge,
    });
    res.json({
      user: { id, email, name, role },
      ...(req.body.client === 'app' ? { token: raw } : {}),
    });
  }

  router.post('/auth/signup', requireBody, async (req, res) => {
    const email = text(req.body.email).toLowerCase();
    const name = text(req.body.name);
    const role = text(req.body.role);
    const pass = typeof req.body.password === 'string' ? req.body.password : '';
    const fields = {};
    if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      fields.email = 'Enter a valid email address';
    if (pass.length < 8 || pass.length > 200) fields.password = 'Use 8 to 200 characters';
    if (!name || name.length > 200) fields.name = 'Enter a name of up to 200 characters';
    if (!['visitor', 'lister'].includes(role)) fields.role = 'Choose visitor or lister';
    if (Object.keys(fields).length)
      return res.status(400).json({ error: 'Please check your account details', fields });
    const { digest, salt } = password(pass);
    let id;
    try {
      id = await db.run('INSERT INTO users (email,password,salt,role,name) VALUES (?,?,?,?,?)', [
        email,
        digest,
        salt,
        role,
        name,
      ]);
    } catch (error) {
      if (!error.message.includes('UNIQUE constraint failed')) throw error;
      const message = 'That email is already registered';
      return res.status(409).json({ error: message, fields: { email: message } });
    }
    await session(req, res, { id, email, name, role });
  });

  router.post('/auth/login', requireBody, async (req, res) => {
    const user = await db.get('SELECT * FROM users WHERE email=?', [
      text(req.body.email).toLowerCase(),
    ]);
    const pass = req.body.password;
    if (
      !user ||
      typeof pass !== 'string' ||
      pass.length > 200 ||
      !matches(pass, user.salt, user.password)
    )
      return res.status(401).json({ error: 'Email or password is incorrect' });
    await session(req, res, user);
  });

  router.post('/auth/logout', async (req, res) => {
    const raw = sessionToken(req);
    if (raw) await db.run('DELETE FROM sessions WHERE token=?', [hash(raw)]);
    res.clearCookie('session');
    res.json({ ok: true });
  });

  router.get('/me', (req, res) => res.json({ user: req.user || null }));
  return router;
}
