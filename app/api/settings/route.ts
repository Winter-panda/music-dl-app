import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const ENV_FILE     = path.join(process.cwd(), '.env.local');
const ALLOWED_KEYS = ['AUDIO_FORMAT', 'AUDIO_QUALITY', 'JELLYFIN_MUSIC_PATH', 'YT_DLP_PATH'];
const VALIDATORS: Record<string, RegExp> = {
  AUDIO_FORMAT:        /^(flac|mp3|m4a|ogg|opus|wav)$/,
  AUDIO_QUALITY:       /^[0-9]$/,
  JELLYFIN_MUSIC_PATH: /^\/[^\0;|&`$<>]{1,512}$/,
  YT_DLP_PATH:         /^[a-zA-Z0-9/_.-]{1,256}$/,
};

function parseEnv(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    result[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim();
  }
  return result;
}

function writeEnv(vars: Record<string, string>, original: string): string {
  let content = original;
  for (const [key, value] of Object.entries(vars)) {
    const regex = new RegExp(`^(${key}=).*$`, 'm');
    if (regex.test(content)) content = content.replace(regex, `$1${value}`);
    else content += `\n${key}=${value}`;
  }
  return content;
}

export async function GET() {
  try {
    const all      = parseEnv(fs.readFileSync(ENV_FILE, 'utf8'));
    const settings: Record<string, string> = {};
    for (const key of ALLOWED_KEYS) settings[key] = all[key] || '';
    const cookiesPath = path.join(process.cwd(), 'cookies.txt');
    const cookiesExist = fs.existsSync(cookiesPath);
    const cookiesAge   = cookiesExist ? Math.round((Date.now() - fs.statSync(cookiesPath).mtimeMs) / 60000) : null;
    return NextResponse.json({ settings, cookiesExist, cookiesAge });
  } catch (e) { return NextResponse.json({ error: String(e) }, { status: 500 }); }
}

export async function POST(request: NextRequest) {
  try {
    const body    = await request.json();
    const content = fs.readFileSync(ENV_FILE, 'utf8');
    const toWrite: Record<string, string> = {};
    const errors: string[] = [];
    for (const key of ALLOWED_KEYS) {
      if (body[key] === undefined) continue;
      const value = String(body[key]);
      if (VALIDATORS[key] && !VALIDATORS[key].test(value)) { errors.push(`Valeur invalide pour ${key}`); continue; }
      toWrite[key] = value;
    }
    if (errors.length > 0) return NextResponse.json({ error: errors.join(', ') }, { status: 400 });
    fs.writeFileSync(ENV_FILE, writeEnv(toWrite, content), 'utf8');
    for (const [k, v] of Object.entries(toWrite)) process.env[k] = v;
    return NextResponse.json({ ok: true });
  } catch (e) { return NextResponse.json({ error: String(e) }, { status: 500 }); }
}

export async function PUT() {
  try {
    const PYTHON = process.env.PYTHON_PATH || 'python3';
    const script = path.join(process.cwd(), 'scripts', 'export_cookies.py');
    if (!fs.existsSync(script)) return NextResponse.json({ error: 'Script introuvable' }, { status: 404 });
    execFileSync(PYTHON, [script], { timeout: 15000 });
    const cookiesPath = path.join(process.cwd(), 'cookies.txt');
    const cookiesAge  = fs.existsSync(cookiesPath) ? Math.round((Date.now() - fs.statSync(cookiesPath).mtimeMs) / 60000) : null;
    return NextResponse.json({ ok: true, cookiesAge });
  } catch (e) { return NextResponse.json({ error: String(e) }, { status: 500 }); }
}
