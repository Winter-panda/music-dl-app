import { createHmac, timingSafeEqual } from 'crypto';

const PIN            = process.env.APP_PIN || '';
const SESSION_SECRET = process.env.SESSION_SECRET || 'dev-secret-change-me';

export function signToken(pin: string): string {
  return createHmac('sha256', SESSION_SECRET).update(pin).digest('hex');
}

export function verifyToken(token: string): boolean {
  if (!PIN) return true;
  const expected = Buffer.from(signToken(PIN));
  const actual   = Buffer.from(token);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}
