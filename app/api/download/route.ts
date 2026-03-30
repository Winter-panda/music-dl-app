import { NextRequest, NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { spawn } from 'child_process';
import path from 'path';
import { queue, DownloadJob } from '@/lib/queue';
import { downloadTrack, downloadAlbum } from '@/lib/downloader';

const PYTHON = process.env.PYTHON_PATH || 'python3';
const SEARCH_SCRIPT = process.env.SEARCH_SCRIPT_PATH || path.join(process.cwd(), 'scripts', 'search.py');

type AlbumTrack = { videoId: string; title: string; trackNumber?: number };

// Récupère les pistes d'un album directement via Python (sans HTTP interne)
async function fetchAlbumTracks(browseId: string): Promise<AlbumTrack[]> {
  return new Promise((resolve) => {
    const proc = spawn(PYTHON, [SEARCH_SCRIPT, '--album-tracks', browseId]);
    let out = '';
    proc.stdout.on('data', (d: Buffer) => { out += d.toString(); });
    proc.on('close', () => {
      try {
        const data = JSON.parse(out);
        resolve(data.tracks || []);
      } catch { resolve([]); }
    });
  });
}


// ─── Reprise automatique au démarrage ────────────────────────────────────────
let hasResumed = false;
async function resumePendingJobs() {
  if (hasResumed) return;
  hasResumed = true;
  const pending = queue.getPendingJobs();
  if (pending.length === 0) return;
  console.log(`[queue] Reprise de ${pending.length} job(s) en attente...`);
  for (const job of pending) {
    await new Promise(r => setTimeout(r, 1000)); // délai entre reprises
    (async () => {
      try {
        if (job.type === 'track' && job.videoId) {
          await downloadTrack(job.id, job.videoId, job.artist, job.title);
        } else if (job.type === 'album' && job.browseId) {
          const tracks = job.tracks && job.tracks.length > 0
            ? job.tracks
            : await fetchAlbumTracks(job.browseId);
          await downloadAlbum(job.id, job.browseId, job.artist, job.title, tracks);
        }
      } catch (e) {
        if (!queue.isCancelled(job.id)) {
          queue.update(job.id, { status: 'error', error: String(e) });
        }
      }
    })();
  }
}

// Lance la reprise au premier accès à la route status
resumePendingJobs();

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { type, videoId, browseId, title, artist, album, thumbnail, tracks } = body;

  if (type === 'track' && !videoId) {
    return NextResponse.json({ error: 'videoId required for track' }, { status: 400 });
  }
  if (type === 'album' && !browseId) {
    return NextResponse.json({ error: 'browseId required for album' }, { status: 400 });
  }

  const active = queue.getActive();
  const duplicate = active.find(j =>
    (j.type === 'track' && j.videoId === videoId) ||
    (j.type === 'album' && j.browseId === browseId)
  );
  if (duplicate) {
    return NextResponse.json({ error: "Déjà en file d'attente", jobId: duplicate.id }, { status: 409 });
  }

  const jobId = uuidv4();
  const job: DownloadJob = {
    id: jobId, type,
    title: title || 'Inconnu',
    artist: artist || 'Inconnu',
    thumbnail, videoId, browseId,
    tracks: tracks?.length,
    status: 'queued', progress: 0,
    createdAt: new Date(),
  };

  queue.add(job);

  (async () => {
    try {
      if (type === 'track') {
        await downloadTrack(jobId, videoId, artist, title, album);
      } else if (type === 'album') {
        await downloadAlbum(jobId, browseId, artist, title, tracks || []);
      }
    } catch (e) {
      if (!queue.isCancelled(jobId)) {
        queue.update(jobId, { status: 'error', error: String(e) });
      }
    }
  })();

  return NextResponse.json({ jobId, message: 'Téléchargement ajouté à la file' });
}

// DELETE /api/download?id=xxx → annule un job
export async function DELETE(request: NextRequest) {
  const id = new URL(request.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

  const ok = queue.cancel(id);
  if (!ok) return NextResponse.json({ error: 'Job introuvable ou déjà terminé' }, { status: 404 });

  return NextResponse.json({ ok: true });
}

// PATCH /api/download?id=xxx → retry un job annulé/en erreur
export async function PATCH(request: NextRequest) {
  const id = new URL(request.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

  const job = queue.retry(id);
  if (!job) return NextResponse.json({ error: 'Job introuvable ou non retryable' }, { status: 404 });

  (async () => {
    try {
      if (job.type === 'track' && job.videoId) {
        await downloadTrack(job.id, job.videoId, job.artist, job.title);
      } else if (job.type === 'album' && job.browseId) {
        // Récupère les pistes directement via Python — pas de fetch HTTP interne
        const tracks = await fetchAlbumTracks(job.browseId);
        await downloadAlbum(job.id, job.browseId, job.artist, job.title, tracks);
      }
    } catch (e) {
      if (!queue.isCancelled(job.id)) {
        queue.update(job.id, { status: 'error', error: String(e) });
      }
    }
  })();

  return NextResponse.json({ ok: true, jobId: job.id });
}

export async function GET() {
  return NextResponse.json({ jobs: queue.getAll() });
}
