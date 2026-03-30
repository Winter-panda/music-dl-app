import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';

const MUSIC_PATH  = process.env.JELLYFIN_MUSIC_PATH || '';
const PYTHON      = process.env.PYTHON_PATH || 'python3';
const coverCache  = new Map<string, { data: Buffer; mime: string; ts: number }>();
const CACHE_TTL   = 24 * 60 * 60 * 1000;

function isSafePath(targetPath: string): boolean {
  if (!MUSIC_PATH) return false;
  const safeRoot = path.resolve(MUSIC_PATH);
  const resolved = path.resolve(targetPath);
  return resolved === safeRoot || resolved.startsWith(safeRoot + path.sep);
}

async function extractCoverFromAudio(albumPath: string): Promise<{ data: Buffer; mime: string } | null> {
  return new Promise((resolve) => {
    const script = `
import sys, json, os, base64
album_path = sys.argv[1]
audio_exts = {'.flac', '.mp3', '.m4a', '.ogg', '.opus'}
try:
    files = sorted([f for f in os.listdir(album_path) if os.path.splitext(f)[1].lower() in audio_exts])
    if not files:
        print(json.dumps(None)); sys.exit(0)
    first = os.path.join(album_path, files[0])
    ext = os.path.splitext(files[0])[1].lower()
    if ext == '.flac':
        from mutagen.flac import FLAC
        audio = FLAC(first)
        pics = audio.pictures
        if pics:
            print(json.dumps({'data': base64.b64encode(pics[0].data).decode(), 'mime': pics[0].mime})); sys.exit(0)
    elif ext == '.mp3':
        from mutagen.id3 import ID3
        audio = ID3(first)
        for tag in audio.values():
            if hasattr(tag, 'data') and hasattr(tag, 'mime'):
                print(json.dumps({'data': base64.b64encode(tag.data).decode(), 'mime': tag.mime})); sys.exit(0)
    elif ext in {'.m4a', '.mp4'}:
        from mutagen.mp4 import MP4, MP4Cover
        audio = MP4(first)
        covr = audio.tags.get('covr')
        if covr:
            item = covr[0]
            mime = 'image/jpeg' if item.imageformat == MP4Cover.FORMAT_JPEG else 'image/png'
            print(json.dumps({'data': base64.b64encode(bytes(item)).decode(), 'mime': mime})); sys.exit(0)
except Exception: pass
print(json.dumps(None))
`;
    const proc = spawn(PYTHON, ['-c', script, albumPath]);
    let out = '';
    proc.stdout.on('data', (d: Buffer) => { out += d.toString(); });
    proc.on('close', () => {
      try {
        const result = JSON.parse(out.trim());
        if (result?.data) resolve({ data: Buffer.from(result.data, 'base64'), mime: result.mime || 'image/jpeg' });
        else resolve(null);
      } catch { resolve(null); }
    });
    setTimeout(() => { proc.kill(); resolve(null); }, 5000);
  });
}

export async function GET(request: NextRequest) {
  const url        = new URL(request.url);
  const targetPath = url.searchParams.get('path') || url.searchParams.get('album');
  if (!targetPath) return NextResponse.json({ error: 'path required' }, { status: 400 });

  if (!isSafePath(targetPath)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const resolved = path.resolve(targetPath);
  if (!fs.existsSync(resolved)) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const stats = fs.statSync(resolved);

  if (stats.isFile()) {
    const ext = path.extname(resolved).toLowerCase();
    if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext))
      return NextResponse.json({ error: 'Not an image' }, { status: 400 });
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return new NextResponse(new Uint8Array(fs.readFileSync(resolved)), {
      headers: { 'Content-Type': mime, 'Cache-Control': 'public, max-age=86400' },
    });
  }

  if (stats.isDirectory()) {
    const cached = coverCache.get(resolved);
    if (cached && Date.now() - cached.ts < CACHE_TTL)
      return new NextResponse(new Uint8Array(cached.data), { headers: { 'Content-Type': cached.mime, 'Cache-Control': 'public, max-age=86400' } });

    const imgExts  = ['.jpg', '.jpeg', '.png', '.webp'];
    const imgNames = ['cover', 'folder', 'front', 'artwork', 'album'];
    let imgFile: string | null = null;
    try {
      const files = fs.readdirSync(resolved);
      for (const name of imgNames) {
        for (const ext of imgExts) {
          const candidate = files.find(f => f.toLowerCase() === name + ext);
          if (candidate) { imgFile = path.join(resolved, candidate); break; }
        }
        if (imgFile) break;
      }
      if (!imgFile) {
        const anyImg = files.find(f => imgExts.includes(path.extname(f).toLowerCase()));
        if (anyImg) imgFile = path.join(resolved, anyImg);
      }
    } catch {}

    if (imgFile) {
      const ext  = path.extname(imgFile).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      const buf  = fs.readFileSync(imgFile);
      coverCache.set(resolved, { data: buf, mime, ts: Date.now() });
      return new NextResponse(new Uint8Array(buf), { headers: { 'Content-Type': mime, 'Cache-Control': 'public, max-age=86400' } });
    }

    const cover = await extractCoverFromAudio(resolved);
    if (cover) {
      coverCache.set(resolved, { ...cover, ts: Date.now() });
      return new NextResponse(new Uint8Array(cover.data), { headers: { 'Content-Type': cover.mime, 'Cache-Control': 'public, max-age=86400' } });
    }
    return NextResponse.json({ error: 'No cover found' }, { status: 404 });
  }

  return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
}
