import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';

const YT_DLP       = process.env.YT_DLP_PATH || 'yt-dlp';
const COOKIES_FILE = path.join(process.cwd(), 'cookies.txt');
const VIDEO_ID_RE  = /^[A-Za-z0-9_-]{11}$/;

async function getStreamUrl(videoId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const args = [
      `https://music.youtube.com/watch?v=${videoId}`,
      '--get-url', '--format', 'bestaudio[ext=webm]/bestaudio/best', '--no-playlist',
    ];
    if (fs.existsSync(COOKIES_FILE)) args.push('--cookies', COOKIES_FILE);
    const proc = spawn(YT_DLP, args);
    let out = '', err = '';
    proc.stdout.on('data', (d: Buffer) => { out += d.toString(); });
    proc.stderr.on('data', (d: Buffer) => { err += d.toString(); });
    proc.on('close', (code) => {
      const url = out.trim().split('\n')[0];
      if (code === 0 && url.startsWith('http')) resolve(url);
      else reject(new Error(err || 'Failed to get stream URL'));
    });
  });
}

export async function GET(request: NextRequest) {
  const videoId = new URL(request.url).searchParams.get('videoId');
  if (!videoId) return NextResponse.json({ error: 'videoId required' }, { status: 400 });
  if (!VIDEO_ID_RE.test(videoId)) return NextResponse.json({ error: 'videoId invalide' }, { status: 400 });

  try {
    const streamUrl = await getStreamUrl(videoId);
    const upstream  = await fetch(streamUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Range': request.headers.get('range') || 'bytes=0-' },
    });
    const headers = new Headers();
    headers.set('Content-Type', upstream.headers.get('content-type') || 'audio/webm');
    headers.set('Accept-Ranges', 'bytes');
    headers.set('Cache-Control', 'no-cache');
    const contentLength = upstream.headers.get('content-length');
    const contentRange  = upstream.headers.get('content-range');
    if (contentLength) headers.set('Content-Length', contentLength);
    if (contentRange)  headers.set('Content-Range', contentRange);
    return new NextResponse(upstream.body, { status: upstream.status, headers });
  } catch (e) { return NextResponse.json({ error: String(e) }, { status: 500 }); }
}
