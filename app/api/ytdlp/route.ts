import { NextRequest, NextResponse } from 'next/server';
import { execSync, spawn } from 'child_process';

const YT_DLP = process.env.YT_DLP_PATH || 'yt-dlp';

function getCurrentVersion(): string {
  try {
    return execSync(`${YT_DLP} --version 2>/dev/null`).toString().trim();
  } catch { return 'inconnu'; }
}

function getLatestVersion(): string {
  try {
    const res = execSync(`pip index versions yt-dlp 2>/dev/null | head -1`).toString().trim();
    const m = res.match(/\(([^)]+)\)/);
    return m ? m[1].split(',')[0].trim() : 'inconnu';
  } catch { return 'inconnu'; }
}

export async function GET() {
  const current = getCurrentVersion();
  const latest  = getLatestVersion();
  const normalize = (v: string) => v.split(".").map(n => parseInt(n)||0).join(".");
  return NextResponse.json({ current, latest, upToDate: normalize(current) === normalize(latest) });
}

export async function POST(request: NextRequest) {
  const { action } = await request.json();
  if (action !== 'update') return NextResponse.json({ error: 'action invalide' }, { status: 400 });

  return new Promise<NextResponse>((resolve) => {
    const proc = spawn('pip', ['install', '-U', 'yt-dlp', '--break-system-packages']);
    let out = '', err = '';
    proc.stdout.on('data', (d: Buffer) => { out += d.toString(); });
    proc.stderr.on('data', (d: Buffer) => { err += d.toString(); });
    proc.on('close', (code) => {
      if (code === 0) {
        const newVersion = getCurrentVersion();
        resolve(NextResponse.json({ ok: true, version: newVersion, log: out }));
      } else {
        resolve(NextResponse.json({ error: err || 'Échec mise à jour' }, { status: 500 }));
      }
    });
    setTimeout(() => { proc.kill(); resolve(NextResponse.json({ error: 'Timeout' }, { status: 500 })); }, 60000);
  });
}
