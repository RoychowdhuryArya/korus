export const text = (value) => (typeof value === 'string' ? value.trim() : '');

export const sessionToken = (req) =>
  req.get('authorization')?.replace(/^Bearer\s+/i, '') ||
  /(?:^|;\s*)session=([^;]+)/.exec(req.get('cookie') || '')?.[1];

export const requireBody = (req, res, next) =>
  req.body && typeof req.body === 'object' && !Array.isArray(req.body)
    ? next()
    : res.status(400).json({ error: 'Send the request body as a JSON object' });

export const requireUser = (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: 'Please log in' });

export const requireRole = (role, message) => (req, res, next) =>
  req.user.role === role ? next() : res.status(403).json({ error: message });
