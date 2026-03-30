import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { queue } from '@/lib/queue';

const MUSIC_PATH  = process.env.JELLYFIN_MUSIC_PATH || '';
const STATS_FILE  = path.join(process.cwd(), '.stats.json');
const GENRES_FILE = path.join(process.cwd(), '.genres.json');

function getDiskUsage(): { used: number; total: number; musicSize: number } {
  if (!MUSIC_PATH) return { used: 0, total: 0, musicSize: 0 };
  try {
    const dfOut = execFileSync('df', ['-k', MUSIC_PATH], { stdio: ['pipe', 'pipe', 'pipe'] })
      .toString().trim().split('\n').pop() || '';
    const parts = dfOut.split(/\s+/);
    const total = parseInt(parts[1]) * 1024;
    const used  = parseInt(parts[2]) * 1024;
    const duOut = execFileSync('du', ['-sk', MUSIC_PATH], { stdio: ['pipe', 'pipe', 'pipe'] })
      .toString().trim().split('\t')[0];
    const musicSize = parseInt(duOut) * 1024;
    return { used, total, musicSize };
  } catch { return { used: 0, total: 0, musicSize: 0 }; }
}

function formatBytes(bytes: number): string {
  if (bytes >= 1e12) return `${(bytes / 1e12).toFixed(1)} To`;
  if (bytes >= 1e9)  return `${(bytes / 1e9).toFixed(1)} Go`;
  if (bytes >= 1e6)  return `${(bytes / 1e6).toFixed(0)} Mo`;
  return `${bytes} o`;
}

function loadGenres(): Record<string, string[]> {
  try {
    if (fs.existsSync(GENRES_FILE)) return JSON.parse(fs.readFileSync(GENRES_FILE, 'utf8'));
  } catch {}
  return {};
}

export async function GET() {
  let downloads: Array<{ date: string; artist: string; title: string; type: string }> = [];
  try {
    if (fs.existsSync(STATS_FILE)) downloads = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8')).downloads || [];
  } catch {}

  const today = new Date().toISOString().slice(0, 10);

  const artistCount: Record<string, number> = {};
  for (const d of downloads) artistCount[d.artist] = (artistCount[d.artist] || 0) + 1;
  const topArtists = Object.entries(artistCount).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({ name, count }));

  const history: Record<string, number> = {};
  for (let i = 29; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    history[d.toISOString().slice(0, 10)] = 0;
  }
  for (const d of downloads) { if (history[d.date] !== undefined) history[d.date]++; }

  const disk = getDiskUsage();
  const genresMap = loadGenres();
  const genreCount: Record<string, number> = {};
  for (const genres of Object.values(genresMap))
    for (const g of genres) { if (g && g !== 'Autre') genreCount[g] = (genreCount[g] || 0) + 1; }
  const topGenres = Object.entries(genreCount).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, count]) => ({ name, count }));

  const activeJobs = queue.getAll().filter(j => ['queued', 'downloading', 'processing'].includes(j.status));

  return NextResponse.json({
    today: downloads.filter(d => d.date === today).length,
    total: downloads.length, topArtists,
    history: Object.entries(history).map(([date, count]) => ({ date, count })),
    topGenres, genresReady: Object.keys(genresMap).length > 0,
    disk: {
      musicSize: formatBytes(disk.musicSize), musicSizeRaw: disk.musicSize,
      total: formatBytes(disk.total), totalRaw: disk.total,
      used: formatBytes(disk.used), usedRaw: disk.used,
      percent: disk.total > 0 ? Math.round((disk.musicSize / disk.total) * 100) : 0,
    },
    activeDownloads: activeJobs.length,
  });
}
