import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const MUSIC_PATH = process.env.JELLYFIN_MUSIC_PATH || '';
const AUDIO_EXTS = new Set(['.flac', '.mp3', '.m4a', '.ogg', '.opus', '.wav']);

function normalizeStr(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[''`\u2018\u2019]/g, "'").replace(/[^a-z0-9\s']/g, ' ').replace(/\s+/g, ' ').trim();
}

function findCoverFile(dirPath: string): string | null {
  try {
    const files = fs.readdirSync(dirPath);
    const imgNames = ['cover', 'folder', 'front', 'artwork'];
    const imgExts  = ['.jpg', '.jpeg', '.png', '.webp'];
    for (const name of imgNames) {
      for (const ext of imgExts) {
        if (files.find(f => f.toLowerCase() === name + ext)) {
          return path.join(dirPath, files.find(f => f.toLowerCase() === name + ext)!);
        }
      }
    }
    const anyImg = files.find(f => imgExts.includes(path.extname(f).toLowerCase()));
    if (anyImg) return path.join(dirPath, anyImg);
  } catch {}
  return null;
}

export interface LibTrack {
  title: string;
  track: number;
  artist: string;
  album: string;
  filename: string;
}

export interface LibAlbum {
  name: string;
  tracks: number;
  cover: string | null;      // fichier image si présent
  albumPath: string;         // chemin dossier album (pour extraction cover FLAC)
  trackList?: LibTrack[];
}

export interface LibArtist {
  name: string;
  albums: LibAlbum[];
  totalTracks: number;
}

function parseTrackName(filename: string): { track: number; title: string } {
  const noExt = filename.replace(/\.[^.]+$/, '');
  const m = noExt.match(/^(\d+)\s*[-–]\s*(.+?)(?:\s*[-–]\s*[^-–]+)?$/);
  if (m) return { track: parseInt(m[1]), title: m[2].trim() };
  return { track: 0, title: noExt };
}

export async function GET() {
  if (!MUSIC_PATH || !fs.existsSync(MUSIC_PATH)) {
    return NextResponse.json({ library: [], albums: [], albumsNorm: [], artists: [], artistsNorm: [], stats: { artists: 0, albums: 0, tracks: 0 } });
  }

  try {
    const library: LibArtist[] = [];
    const albums: string[]     = [];
    const albumsNorm: string[] = [];
    const artists: string[]    = [];
    const artistsNorm: string[]= [];
    let totalTracks = 0;

    const artistDirs = fs.readdirSync(MUSIC_PATH, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name));

    for (const artistDir of artistDirs) {
      artists.push(artistDir.name);
      artistsNorm.push(normalizeStr(artistDir.name));

      const artistPath = path.join(MUSIC_PATH, artistDir.name);
      const artistEntry: LibArtist = { name: artistDir.name, albums: [], totalTracks: 0 };

      try {
        const albumDirs = fs.readdirSync(artistPath, { withFileTypes: true })
          .filter(d => d.isDirectory())
          .sort((a, b) => a.name.localeCompare(b.name));

        for (const albumDir of albumDirs) {
          albums.push(albumDir.name);
          albumsNorm.push(normalizeStr(albumDir.name));

          const albumPath  = path.join(artistPath, albumDir.name);
          const trackList: LibTrack[] = [];

          try {
            const files = fs.readdirSync(albumPath)
              .filter(f => AUDIO_EXTS.has(path.extname(f).toLowerCase()))
              .sort();
            for (const file of files) {
              const parsed = parseTrackName(file);
              trackList.push({ title: parsed.title, track: parsed.track, artist: artistDir.name, album: albumDir.name, filename: file });
            }
          } catch {}

          totalTracks += trackList.length;
          artistEntry.totalTracks += trackList.length;
          artistEntry.albums.push({
            name: albumDir.name,
            tracks: trackList.length,
            cover: findCoverFile(albumPath),
            albumPath,                          // ← clé pour extraction cover FLAC
            trackList,
          });
        }
      } catch {}

      if (artistEntry.albums.length > 0) library.push(artistEntry);
    }

    return NextResponse.json({
      library, albums, albumsNorm, artists, artistsNorm,
      stats: { artists: artists.length, albums: albums.length, tracks: totalTracks },
    });
  } catch (e) {
    return NextResponse.json({ library: [], albums: [], albumsNorm: [], artists: [], artistsNorm: [], stats: { artists: 0, albums: 0, tracks: 0 }, error: String(e) });
  }
}
