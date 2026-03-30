import { NextResponse } from 'next/server';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';

const PYTHON        = process.env.PYTHON_PATH || 'python3';
const SEARCH_SCRIPT = process.env.SEARCH_SCRIPT_PATH || path.join(process.cwd(), 'scripts', 'search.py');
const MUSIC_PATH    = process.env.JELLYFIN_MUSIC_PATH || '';

// Cache suggestions en mémoire — valide 6h
let suggestionsCache: { data: unknown; ts: number } | null = null;
const CACHE_TTL = 6 * 60 * 60 * 1000;

async function getLocalArtists(): Promise<string[]> {
  if (!MUSIC_PATH || !fs.existsSync(MUSIC_PATH)) return [];
  try {
    return fs.readdirSync(MUSIC_PATH, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name)
      .filter(n => !n.startsWith('.'));
  } catch { return []; }
}

async function searchArtist(name: string): Promise<string | null> {
  return new Promise((resolve) => {
    const proc = spawn(PYTHON, [SEARCH_SCRIPT, name, '--type', 'artists', '--limit', '1']);
    let out = '';
    proc.stdout.on('data', (d: Buffer) => { out += d.toString(); });
    proc.on('close', () => {
      try {
        const results = JSON.parse(out);
        resolve(results[0]?.browseId || null);
      } catch { resolve(null); }
    });
    setTimeout(() => { proc.kill(); resolve(null); }, 3000);
  });
}

async function getRelatedArtists(browseId: string): Promise<Array<{ title: string; browseId: string; thumbnail: string; subscribers: string }>> {
  return new Promise((resolve) => {
    const proc = spawn(PYTHON, [SEARCH_SCRIPT, '--related', browseId]);
    let out = '';
    proc.stdout.on('data', (d: Buffer) => { out += d.toString(); });
    proc.on('close', () => {
      try { resolve(JSON.parse(out)); }
      catch { resolve([]); }
    });
    setTimeout(() => { proc.kill(); resolve([]); }, 5000);
  });
}

export async function GET(request: Request) {
  // Cache hit
  const forceRefresh = request.url?.includes("refresh=1");
  if (!forceRefresh && suggestionsCache && Date.now() - suggestionsCache.ts < CACHE_TTL) {
    return NextResponse.json(suggestionsCache.data);
  }

  const localArtists = await getLocalArtists();
  if (localArtists.length === 0) {
    return NextResponse.json({ suggestions: [], basedOn: [] });
  }

  // Sélectionne 4 artistes aléatoires de la bibliothèque
  const shuffled = [...localArtists].sort(() => Math.random() - 0.5).slice(0, 4);
  const localSet  = new Set(localArtists.map(a => a.toLowerCase()));

  const suggestions: Array<{ title: string; browseId: string; thumbnail: string; subscribers: string; basedOn: string }> = [];
  const seen = new Set<string>();

  for (const artistName of shuffled) {
    const browseId = await searchArtist(artistName);
    if (!browseId) continue;

    const related = await getRelatedArtists(browseId);
    for (const r of related) {
      if (!r.browseId || seen.has(r.browseId)) continue;
      // Filtre les artistes déjà dans la bibliothèque
      if (localSet.has(r.title.toLowerCase())) continue;
      seen.add(r.browseId);
      suggestions.push({ ...r, basedOn: artistName });
      if (suggestions.length >= 12) break;
    }
    if (suggestions.length >= 12) break;
  }

  const result = { suggestions, basedOn: shuffled };
  suggestionsCache = { data: result, ts: Date.now() };

  return NextResponse.json(result);
}
