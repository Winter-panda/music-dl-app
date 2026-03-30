import { EventEmitter } from 'events';
import { ChildProcess } from 'child_process';
import fs from 'fs';
import path from 'path';

export type DownloadStatus = 'queued' | 'downloading' | 'processing' | 'done' | 'error' | 'cancelled';

export interface DownloadJob {
  id: string;
  type: 'track' | 'album';
  title: string;
  artist: string;
  thumbnail?: string;
  videoId?: string;
  browseId?: string;
  tracks?: Array<{ videoId: string; title: string; trackNumber?: number }>;
  status: DownloadStatus;
  progress: number;
  currentTrack?: string;
  error?: string;
  createdAt: Date;
  completedAt?: Date;
  outputPath?: string;
}

const PERSIST_FILE = path.join(process.cwd(), '.queue.json');

function saveQueue(jobs: Map<string, DownloadJob>) {
  try {
    const data = Array.from(jobs.values()).map(j => ({
      ...j,
      createdAt: j.createdAt.toISOString(),
      completedAt: j.completedAt?.toISOString(),
    }));
    fs.writeFileSync(PERSIST_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (e) {
    console.error('[queue] Erreur sauvegarde:', e);
  }
}

function loadQueue(): DownloadJob[] {
  try {
    if (!fs.existsSync(PERSIST_FILE)) return [];
    const raw = JSON.parse(fs.readFileSync(PERSIST_FILE, 'utf8'));
    return raw.map((j: DownloadJob & { createdAt: string; completedAt?: string }) => ({
      ...j,
      createdAt:   new Date(j.createdAt),
      completedAt: j.completedAt ? new Date(j.completedAt) : undefined,
      // Les jobs interrompus (downloading/processing) passent en queued pour retry
      status: ['downloading', 'processing', 'queued'].includes(j.status) ? 'queued' : j.status,
      progress: ['downloading', 'processing', 'queued'].includes(j.status) ? 0 : j.progress,
      currentTrack: undefined,
    }));
  } catch {
    return [];
  }
}

class DownloadQueue extends EventEmitter {
  private jobs:        Map<string, DownloadJob> = new Map();
  private processes:  Map<string, ChildProcess> = new Map();
  private cancelFlags:Map<string, boolean>      = new Map();

  constructor() {
    super();
    // Charge les jobs persistés au démarrage
    const saved = loadQueue();
    for (const job of saved) {
      this.jobs.set(job.id, job);
      this.cancelFlags.set(job.id, false);
    }
    if (saved.length > 0) {
      console.log(`[queue] ${saved.length} jobs restaurés depuis le disque`);
    }
  }

  add(job: DownloadJob) {
    this.jobs.set(job.id, job);
    this.cancelFlags.set(job.id, false);
    this.emit('update', job);
    saveQueue(this.jobs);
  }

  update(id: string, patch: Partial<DownloadJob>) {
    const job = this.jobs.get(id);
    if (!job) return;
    const updated = { ...job, ...patch };
    this.jobs.set(id, updated);
    this.emit('update', updated);
    saveQueue(this.jobs);
  }

  registerProcess(id: string, proc: ChildProcess) {
    this.processes.set(id, proc);
  }

  unregisterProcess(id: string) {
    this.processes.delete(id);
  }

  isCancelled(id: string): boolean {
    return this.cancelFlags.get(id) === true;
  }

  cancel(id: string): boolean {
    const job = this.jobs.get(id);
    if (!job) return false;
    if (!['queued', 'downloading', 'processing'].includes(job.status)) return false;
    this.cancelFlags.set(id, true);
    const proc = this.processes.get(id);
    if (proc) {
      try { proc.kill('SIGTERM'); } catch {}
      this.processes.delete(id);
    }
    this.update(id, { status: 'cancelled', progress: 0, currentTrack: undefined });
    return true;
  }

  retry(id: string): DownloadJob | null {
    const job = this.jobs.get(id);
    if (!job) return null;
    if (!['error', 'cancelled'].includes(job.status)) return null;
    this.cancelFlags.set(id, false);
    const retried = { ...job, status: 'queued' as DownloadStatus, progress: 0, error: undefined, currentTrack: undefined };
    this.jobs.set(id, retried);
    this.emit('update', retried);
    saveQueue(this.jobs);
    return retried;
  }

  // Retourne les jobs queued qui doivent être relancés après un redémarrage
  getPendingJobs(): DownloadJob[] {
    return Array.from(this.jobs.values()).filter(j => j.status === 'queued');
  }

  get(id: string): DownloadJob | undefined {
    return this.jobs.get(id);
  }

  getAll(): DownloadJob[] {
    return Array.from(this.jobs.values()).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
    );
  }

  getActive(): DownloadJob[] {
    return this.getAll().filter(j =>
      j.status === 'downloading' || j.status === 'queued' || j.status === 'processing'
    );
  }
}

const globalQueue = globalThis as typeof globalThis & { _dlQueue?: DownloadQueue };
if (!globalQueue._dlQueue) {
  globalQueue._dlQueue = new DownloadQueue();
}
export const queue = globalQueue._dlQueue;
