import { spawn, execFileSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { queue } from './queue';
import { recordDownload } from './stats';

const YT_DLP        = process.env.YT_DLP_PATH        || 'yt-dlp';
const PYTHON        = process.env.PYTHON_PATH         || 'python3';
const JELLYFIN_PATH = process.env.JELLYFIN_MUSIC_PATH || '/tmp/music';
const COOKIES_FILE  = path.join(process.cwd(), 'cookies.txt');
const EXPORT_SCRIPT = path.join(process.cwd(), 'scripts', 'export_cookies.py');

const JELLYFIN_URL        = process.env.JELLYFIN_URL        || 'http://localhost:8096';
const JELLYFIN_API_KEY    = process.env.JELLYFIN_API_KEY    || '';
const JELLYFIN_LIBRARY_ID = process.env.JELLYFIN_LIBRARY_ID || '';

function ensureDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
}

function sanitize(name: string): string {
  return name.replace(/[<>:"/\\|?*]/g, '_').trim();
}

function refreshCookies() {
  try {
    const needsRefresh = !fs.existsSync(COOKIES_FILE) ||
      (Date.now() - fs.statSync(COOKIES_FILE).mtimeMs > 30 * 60 * 1000);
    if (needsRefresh && fs.existsSync(EXPORT_SCRIPT)) {
      console.log('[cookies] Rafraîchissement automatique...');
      execFileSync(PYTHON, [EXPORT_SCRIPT], { timeout: 10000 });
      console.log('[cookies] Cookies mis à jour');
    }
  } catch (e) { console.error('[cookies] Échec:', e); }
}

function cookieArgs(): string[] {
  return fs.existsSync(COOKIES_FILE) ? ['--cookies', COOKIES_FILE] : [];
}

function getFormat():  string { return process.env.AUDIO_FORMAT  || 'flac'; }
function getQuality(): string { return process.env.AUDIO_QUALITY || '0'; }

async function triggerJellyfinScan(): Promise<void> {
  if (!JELLYFIN_API_KEY || !JELLYFIN_LIBRARY_ID) return;
  try {
    const url = `${JELLYFIN_URL}/Items/${JELLYFIN_LIBRARY_ID}/Refresh?Recursive=true&ImageRefreshMode=Default&MetadataRefreshMode=Default&ReplaceAllImages=false&ReplaceAllMetadata=false`;
    const res = await fetch(url, { method: 'POST', headers: { 'X-Emby-Token': JELLYFIN_API_KEY, 'Content-Type': 'application/json' } });
    if (res.ok || res.status === 204) console.log('[jellyfin] Scan déclenché ✓');
    else console.error('[jellyfin] Erreur scan:', res.status);
  } catch (e) { console.error('[jellyfin] Erreur:', e); }
}

export async function downloadTrack(jobId: string, videoId: string, artist: string, title: string, album?: string): Promise<void> {
  if (queue.isCancelled(jobId)) return;
  refreshCookies();

  const artistDir = path.join(JELLYFIN_PATH, sanitize(artist));
  const albumDir  = album ? path.join(artistDir, sanitize(album)) : artistDir;
  ensureDir(albumDir);

  const args = [
    `https://music.youtube.com/watch?v=${videoId}`,
    '--extract-audio', '--audio-format', getFormat(), '--audio-quality', getQuality(),
    '--embed-thumbnail', '--embed-metadata', '--add-metadata',
    '--output', path.join(albumDir, '%(title)s.%(ext)s'),
    '--no-playlist', '--sleep-requests', '5', '--sleep-interval', '3',
    '--progress', '--newline', ...cookieArgs(),
  ];

  return new Promise((resolve, reject) => {
    queue.update(jobId, { status: 'downloading', progress: 0 });
    const proc = spawn(YT_DLP, args);
    queue.registerProcess(jobId, proc);

    proc.stdout.on('data', (data: Buffer) => {
      if (queue.isCancelled(jobId)) return;
      const line = data.toString();
      const match = line.match(/\[download\]\s+([\d.]+)%/);
      if (match) queue.update(jobId, { progress: Math.round(parseFloat(match[1])) });
      if (line.includes('[ExtractAudio]') || line.includes('ffmpeg'))
        queue.update(jobId, { status: 'processing', progress: 95 });
    });
    proc.stderr.on('data', (d: Buffer) => console.error('[yt-dlp]', d.toString()));
    proc.on('close', async (code) => {
      queue.unregisterProcess(jobId);
      if (queue.isCancelled(jobId)) { resolve(); return; }
      if (code === 0) {
        queue.update(jobId, { status: 'done', progress: 100, completedAt: new Date(), outputPath: albumDir });
        recordDownload(artist, title, 'track');
        await triggerJellyfinScan();
        resolve();
      } else {
        queue.update(jobId, { status: 'error', error: `yt-dlp exited with code ${code}` });
        reject(new Error(`yt-dlp exited with code ${code}`));
      }
    });
  });
}

export async function downloadAlbum(
  jobId: string, browseId: string, artist: string, albumTitle: string,
  tracks: Array<{ videoId: string; title: string; trackNumber?: number }>
): Promise<void> {
  refreshCookies();
  const albumDir = path.join(JELLYFIN_PATH, sanitize(artist), sanitize(albumTitle));
  ensureDir(albumDir);
  const total = tracks.length;

  for (let i = 0; i < tracks.length; i++) {
    if (queue.isCancelled(jobId)) return;
    const track = tracks[i];
    if (!track.videoId) continue;
    queue.update(jobId, { currentTrack: track.title, progress: Math.round((i / total) * 100), status: 'downloading' });

    const outputTemplate = path.join(albumDir,
      track.trackNumber ? `${String(track.trackNumber).padStart(2, '0')} - %(title)s.%(ext)s` : '%(title)s.%(ext)s'
    );
    const args = [
      `https://music.youtube.com/watch?v=${track.videoId}`,
      '--extract-audio', '--audio-format', getFormat(), '--audio-quality', getQuality(),
      '--embed-thumbnail', '--embed-metadata', '--add-metadata',
      '--output', outputTemplate, '--no-playlist', '--sleep-requests', '5', '--sleep-interval', '3',
      ...cookieArgs(),
    ];

    await new Promise<void>((resolve, reject) => {
      if (queue.isCancelled(jobId)) { resolve(); return; }
      const proc = spawn(YT_DLP, args);
      queue.registerProcess(jobId, proc);
      proc.stderr.on('data', (d: Buffer) => console.error('[yt-dlp]', d.toString()));
      proc.on('close', (code) => {
        queue.unregisterProcess(jobId);
        if (queue.isCancelled(jobId)) { resolve(); return; }
        if (code === 0) resolve();
        else reject(new Error(`yt-dlp error on track "${track.title}"`));
      });
    });
  }

  if (!queue.isCancelled(jobId)) {
    queue.update(jobId, { status: 'done', progress: 100, currentTrack: undefined, completedAt: new Date(), outputPath: albumDir });
    recordDownload(artist, albumTitle, 'album');
    await triggerJellyfinScan();
  }
}
