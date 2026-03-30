import fs from 'fs';
import path from 'path';

const STATS_FILE = path.join(process.cwd(), '.stats.json');

interface DLRecord {
  date: string;
  artist: string;
  title: string;
  type: 'track' | 'album';
}

interface StatsData {
  downloads: DLRecord[];
}

function loadStats(): StatsData {
  try {
    if (fs.existsSync(STATS_FILE)) return JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
  } catch {}
  return { downloads: [] };
}

function saveStats(data: StatsData) {
  try { fs.writeFileSync(STATS_FILE, JSON.stringify(data), 'utf8'); } catch {}
}

export function recordDownload(artist: string, title: string, type: 'track' | 'album') {
  const data = loadStats();
  data.downloads.push({ date: new Date().toISOString().slice(0, 10), artist, title, type });
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 90);
  const cutoffStr = cutoff.toISOString().slice(0, 10);
  data.downloads = data.downloads.filter(d => d.date >= cutoffStr);
  saveStats(data);
}
