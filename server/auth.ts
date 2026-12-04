import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

// Small sign-in primitives (spec §Auth option a): 6-digit email codes stored as an HMAC,
// random session and invite tokens stored only as SHA-256 hashes.

export const SESSION_COOKIE = 'aw_session';

export const newToken = () => randomBytes(32).toString('base64url');
export const newId = (prefix: string) => `${prefix}_${randomBytes(9).toString('base64url')}`;
export const hashToken = (token: string) => createHash('sha256').update(token).digest('base64url');

export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
export const hmacCode = (secret: string, email: string, code: string) =>
  createHmac('sha256', secret).update(`${email}\n${code}`).digest('base64url');

export function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
