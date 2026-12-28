import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
export const token = () => randomBytes(32).toString('hex');
export const hash = (value) => createHash('sha256').update(value).digest('hex');
export function password(value, salt = token()) {
  return { salt, digest: scryptSync(value, salt, 64).toString('hex') };
}
export function matches(value, salt, digest) {
  const a = Buffer.from(password(value, salt).digest, 'hex'),
    b = Buffer.from(digest, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
