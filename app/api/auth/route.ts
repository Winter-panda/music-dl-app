import { NextRequest, NextResponse } from 'next/server';
import { signToken } from '@/lib/auth';

const PIN         = process.env.APP_PIN || '';
const COOKIE_NAME = 'musicdl_auth';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

interface AttemptState { count: number; firstAttempt: number; }
const attempts  = new Map<string, AttemptState>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS    = 15 * 60 * 1000;

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const state = attempts.get(ip);
  if (!state || now - state.firstAttempt > WINDOW_MS) {
    attempts.set(ip, { count: 1, firstAttempt: now });
    return { allowed: true };
  }
  if (state.count >= MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((WINDOW_MS - (now - state.firstAttempt)) / 1000) };
  }
  state.count++;
  return { allowed: true };
}

export async function POST(request: NextRequest) {
  if (!PIN) return NextResponse.json({ ok: true });

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim()
    || request.headers.get('x-real-ip') || 'unknown';

  const { allowed, retryAfterSec } = checkRateLimit(ip);
  if (!allowed) {
    return NextResponse.json(
      { error: `Trop de tentatives. Réessayez dans ${retryAfterSec}s.` },
      { status: 429, headers: { 'Retry-After': String(retryAfterSec) } }
    );
  }

  let pin: string;
  try { pin = String((await request.json()).pin || ''); }
  catch { return NextResponse.json({ error: 'Corps invalide' }, { status: 400 }); }

  if (pin !== PIN) return NextResponse.json({ error: 'PIN incorrect' }, { status: 401 });

  attempts.delete(ip);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(COOKIE_NAME, signToken(PIN), {
    httpOnly: true, maxAge: COOKIE_MAX_AGE, sameSite: 'lax', path: '/',
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(COOKIE_NAME);
  return response;
}
