import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'child_process';
import path from 'path';
import { enrichQuery } from '@/lib/claude';

const PYTHON = process.env.PYTHON_PATH || 'python3';
const SEARCH_SCRIPT = process.env.SEARCH_SCRIPT_PATH || path.join(process.cwd(), 'scripts', 'search.py');

async function runPythonSearch(query: string, type: string, limit = 10): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const args = [SEARCH_SCRIPT, query, '--type', type, '--limit', String(limit)];
    const proc = spawn(PYTHON, args);
    let stdout = '', stderr = '';
    proc.stdout.on('data', (d: Buffer) => { stdout += d.toString(); });
    proc.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });
    proc.on('close', (code) => {
      if (code !== 0) { reject(new Error(`Python error: ${stderr}`)); return; }
      try { resolve(JSON.parse(stdout)); }
      catch { reject(new Error('Failed to parse Python output')); }
    });
  });
}

async function getAlbumTracks(browseId: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const proc = spawn(PYTHON, [SEARCH_SCRIPT, '--album-tracks', browseId]);
    let stdout = '', stderr = '';
    proc.stdout.on('data', (d: Buffer) => { stdout += d.toString(); });
    proc.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });
    proc.on('close', (code) => {
      if (code !== 0) { reject(new Error(`Failed to get album tracks: ${stderr}`)); return; }
      try { resolve(JSON.parse(stdout)); }
      catch { reject(new Error('Failed to parse album tracks')); }
    });
  });
}

async function getArtistAlbums(browseId: string): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const proc = spawn(PYTHON, [SEARCH_SCRIPT, '--artist-albums', browseId]);
    let stdout = '', stderr = '';
    proc.stdout.on('data', (d: Buffer) => { stdout += d.toString(); });
    proc.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });
    proc.on('close', (code) => {
      if (code !== 0) { reject(new Error(`Failed to get artist albums: ${stderr}`)); return; }
      try { resolve(JSON.parse(stdout)); }
      catch { reject(new Error('Failed to parse artist albums')); }
    });
  });
}

async function getPlaylist(playlistId: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const proc = spawn(PYTHON, [SEARCH_SCRIPT, '--playlist', playlistId]);
    let stdout = '', stderr = '';
    proc.stdout.on('data', (d: Buffer) => { stdout += d.toString(); });
    proc.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });
    proc.on('close', (code) => {
      if (code !== 0) { reject(new Error(`Failed to get playlist: ${stderr}`)); return; }
      try { resolve(JSON.parse(stdout)); }
      catch { reject(new Error('Failed to parse playlist')); }
    });
  });
}

// Extrait l'ID de playlist depuis une URL YouTube Music
function extractPlaylistId(input: string): string | null {
  try {
    const url = new URL(input);
    const list = url.searchParams.get('list');
    if (list) return list;
  } catch {}
  // Format direct : juste l'ID
  if (/^[A-Za-z0-9_-]{10,}$/.test(input.trim())) return input.trim();
  return null;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query      = searchParams.get('q');
  const type       = (searchParams.get('type') || 'songs') as 'songs' | 'albums' | 'artists';
  const browseId   = searchParams.get('browseId');
  const artistId   = searchParams.get('artistId');
  const playlistId = searchParams.get('playlistId');

  // Pistes d'un album
  if (browseId) {
    try {
      const tracks = await getAlbumTracks(browseId);
      return NextResponse.json({ tracks });
    } catch (e) {
      return NextResponse.json({ error: String(e) }, { status: 500 });
    }
  }

  // Albums d'un artiste
  if (artistId) {
    try {
      const albums = await getArtistAlbums(artistId);
      return NextResponse.json({ albums });
    } catch (e) {
      return NextResponse.json({ error: String(e) }, { status: 500 });
    }
  }

  // Playlist directe par ID
  if (playlistId) {
    try {
      const playlist = await getPlaylist(playlistId);
      return NextResponse.json({ playlist });
    } catch (e) {
      return NextResponse.json({ error: String(e) }, { status: 500 });
    }
  }

  if (!query) {
    return NextResponse.json({ error: 'Query required' }, { status: 400 });
  }

  // Détecte si la query est une URL de playlist
  const detectedPlaylistId = extractPlaylistId(query);
  if (detectedPlaylistId && (query.includes('playlist') || query.includes('list='))) {
    try {
      const playlist = await getPlaylist(detectedPlaylistId);
      return NextResponse.json({ playlist, isPlaylist: true });
    } catch (e) {
      return NextResponse.json({ error: String(e) }, { status: 500 });
    }
  }

  try {
    const enriched   = await enrichQuery(query);
    const searchTerm = enriched.searchTerms[0] || query;
    const results    = await runPythonSearch(searchTerm, type, 15);
    return NextResponse.json({ results, enriched, originalQuery: query });
  } catch {
    try {
      const results = await runPythonSearch(query, type, 15);
      return NextResponse.json({ results, originalQuery: query });
    } catch (e2) {
      return NextResponse.json({ error: String(e2) }, { status: 500 });
    }
  }
}
