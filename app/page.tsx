'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Image from 'next/image';

// ─── Types ────────────────────────────────────────────────────────────────────

interface SearchResult {
  type: 'track' | 'album' | 'artist';
  videoId?: string;
  browseId?: string;
  title?: string;
  name?: string;
  artist?: string;
  album?: string;
  year?: string;
  duration?: string;
  trackCount?: number;
  thumbnail?: string;
}

interface DownloadJob {
  id: string;
  type: 'track' | 'album';
  title: string;
  artist: string;
  thumbnail?: string;
  tracks?: number;
  status: 'queued' | 'downloading' | 'processing' | 'done' | 'error' | 'cancelled';
  progress: number;
  currentTrack?: string;
  error?: string;
  createdAt: string;
  completedAt?: string;
  outputPath?: string;
}

interface EnrichedQuery {
  searchTerms: string[];
  suggestedType: 'songs' | 'albums' | 'artists';
  intent: string;
  tips?: string;
}

interface LibStats { artists: number; albums: number; tracks: number; }
interface ArtistSuggestion {
  title: string;
  browseId: string;
  thumbnail: string;
  subscribers: string;
  basedOn: string;
}

interface PlaylistTrack {
  videoId: string;
  title: string;
  artist?: string;
  album?: string;
  duration?: string;
  thumbnail?: string;
  trackNumber?: number;
}

interface PlaylistData {
  type: 'playlist';
  playlistId: string;
  title: string;
  description?: string;
  trackCount: number;
  thumbnail?: string;
  tracks: PlaylistTrack[];
}


interface StatsData {
  today: number;
  total: number;
  topArtists: { name: string; count: number }[];
  history: { date: string; count: number }[];
  topGenres: { name: string; count: number }[];
  genresReady: boolean;
  disk: {
    musicSize: string; musicSizeRaw: number;
    total: string; totalRaw: number;
    used: string; percent: number;
  };
  activeDownloads: number;
}

interface PreviewItem { videoId: string; title: string; artist?: string; thumbnail?: string; }

type SearchType = 'songs' | 'albums' | 'artists';
type ViewMode   = 'list' | 'grid';
type TrackItem  = { videoId?: string; title?: string; artist?: string; duration?: string; trackNumber?: number };

const HISTORY_KEY = 'musicdl_search_history';
const MAX_HISTORY = 10;

function loadHistory(): string[] {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; }
}
function saveHistory(q: string) {
  try {
    const h = loadHistory().filter(x => x !== q);
    localStorage.setItem(HISTORY_KEY, JSON.stringify([q, ...h].slice(0, MAX_HISTORY)));
  } catch {}
}
function clearHistory() { try { localStorage.removeItem(HISTORY_KEY); } catch {} }

function normalizeStr(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[''`\u2018\u2019]/g, "'").replace(/[^a-z0-9\s']/g, ' ').replace(/\s+/g, ' ').trim();
}

// ─── Thumb ────────────────────────────────────────────────────────────────────

function Thumb({ src, alt, size = 44 }: { src?: string; alt: string; size?: number }) {
  const [err, setErr] = useState(false);
  if (!src || err) {
    return (
      <div style={{
        width: size, height: size, flexShrink: 0,
        background: 'linear-gradient(135deg,#1a1a2e,#2a2a40)',
        borderRadius: '4px', display: 'flex', alignItems: 'center',
        justifyContent: 'center', fontSize: size > 36 ? '20px' : '12px', color: '#3a3a5a',
      }}>♪</div>
    );
  }
  return (
    <Image src={src} alt={alt} width={size} height={size}
      style={{ borderRadius: '4px', objectFit: 'cover', flexShrink: 0 }}
      onError={() => setErr(true)} unoptimized />
  );
}

// ─── StatusBadge ──────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: DownloadJob['status'] }) {
  const map: Record<DownloadJob['status'], { label: string; color: string }> = {
    queued:      { label: 'FILE',    color: '#55556f' },
    downloading: { label: 'DL',     color: '#6e56cf' },
    processing:  { label: 'CONV',   color: '#ffd93d' },
    done:        { label: 'OK',     color: '#00c9a7' },
    error:       { label: 'ERR',    color: '#ff6b6b' },
    cancelled:   { label: 'ANNULÉ', color: '#ff6b6b' },
  };
  const s = map[status];
  return (
    <span style={{
      fontSize: '8px', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase',
      color: s.color, border: `1px solid ${s.color}`, borderRadius: '2px',
      padding: '1px 5px', whiteSpace: 'nowrap', flexShrink: 0,
    }}>{s.label}</span>
  );
}

// ─── ProgressBar ──────────────────────────────────────────────────────────────

function ProgressBar({ value, color = '#6e56cf' }: { value: number; color?: string }) {
  return (
    <div style={{ width: '100%', height: '2px', background: 'var(--border)', borderRadius: '1px', overflow: 'hidden', marginTop: '5px' }}>
      <div style={{ width: `${value}%`, height: '100%', background: color, borderRadius: '1px', transition: 'width 0.4s ease' }} />
    </div>
  );
}

// ─── LibBadge ─────────────────────────────────────────────────────────────────

function LibBadge() {
  return (
    <div style={{
      position: 'absolute', bottom: -2, right: -2,
      background: '#00c9a7', borderRadius: '50%', width: 14, height: 14,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: '8px', color: '#000', fontWeight: 700,
    }}>✓</div>
  );
}

// ─── MiniPlayer ───────────────────────────────────────────────────────────────

function MiniPlayer({ item, onClose }: { item: PreviewItem; onClose: () => void }) {
  const audioRef  = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying]   = useState(false);
  const [loading, setLoading]   = useState(true);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError]       = useState('');

  const src = `/api/preview?videoId=${item.videoId}`;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onReady    = () => { setLoading(false); audio.play().then(() => setPlaying(true)).catch(() => {}); };
    const onTime     = () => setProgress(audio.currentTime);
    const onDuration = () => setDuration(audio.duration);
    const onEnded    = () => setPlaying(false);
    const onErr      = () => { setLoading(false); setError('Impossible de charger l\'audio'); };
    audio.addEventListener('canplay', onReady);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('durationchange', onDuration);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onErr);
    return () => {
      audio.removeEventListener('canplay', onReady);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('durationchange', onDuration);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onErr);
      audio.pause();
    };
  }, [item.videoId]);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (playing) { a.pause(); setPlaying(false); }
    else { a.play(); setPlaying(true); }
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = audioRef.current;
    if (!a || !duration) return;
    const r = e.currentTarget.getBoundingClientRect();
    a.currentTime = ((e.clientX - r.left) / r.width) * duration;
  };

  const fmt = (s: number) => {
    if (!s || isNaN(s)) return '0:00';
    return `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;
  };

  return (
    <div style={{
      position: 'fixed', bottom: '24px', left: '24px', zIndex: 999,
      background: 'var(--s2)', border: '1px solid var(--border2)',
      borderRadius: '10px', padding: '12px 14px',
      boxShadow: '0 12px 40px rgba(0,0,0,0.6)', width: '300px',
      animation: 'toast-in 0.2s ease',
    }}>
      <audio ref={audioRef} src={src} preload="auto" />
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
        <Thumb src={item.thumbnail} alt={item.title} size={40} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '11px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</div>
          {item.artist && <div style={{ fontSize: '10px', color: 'var(--dim)', marginTop: '1px' }}>{item.artist}</div>}
        </div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--dim)', fontSize: '14px', cursor: 'pointer' }}>✕</button>
      </div>
      {error ? (
        <div style={{ fontSize: '10px', color: '#ff6b6b', textAlign: 'center', padding: '4px 0' }}>{error}</div>
      ) : (
        <>
          <div onClick={seek} style={{
            width: '100%', height: '3px', background: 'var(--border)',
            borderRadius: '2px', cursor: 'pointer', marginBottom: '8px', overflow: 'hidden',
          }}>
            <div style={{
              width: duration ? `${(progress / duration) * 100}%` : '0%',
              height: '100%', background: 'var(--accent)', borderRadius: '2px',
              transition: 'width 0.2s linear',
            }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '10px', color: 'var(--dim)' }}>{fmt(progress)}</span>
            <button onClick={toggle} disabled={loading} style={{
              background: loading ? 'var(--accent-dim)' : 'var(--accent)',
              border: 'none', borderRadius: '50%', width: 32, height: 32,
              cursor: loading ? 'wait' : 'pointer', color: '#fff', fontSize: '13px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              {loading ? '···' : playing ? '⏸' : '▶'}
            </button>
            <span style={{ fontSize: '10px', color: 'var(--dim)' }}>{fmt(duration)}</span>
          </div>
        </>
      )}
    </div>
  );
}

// ─── Download Toast ───────────────────────────────────────────────────────────

function DownloadWidget({ jobs }: { jobs: DownloadJob[] }) {
  const [open, setOpen] = useState(false);
  const activeJobs   = jobs.filter(j => ['queued','downloading','processing'].includes(j.status));
  const finishedJobs = jobs.filter(j => ['done','error','cancelled'].includes(j.status));
  const total = jobs.length;
  const activeCount = activeJobs.length;

  useEffect(() => { if (total === 0) setOpen(false); }, [total]);
  if (total === 0) return null;

  const globalProgress = activeCount > 0
    ? Math.round(activeJobs.reduce((s, j) => s + j.progress, 0) / activeCount) : 100;
  const pc = (job: DownloadJob) =>
    job.status === 'processing' ? '#ffd93d' : job.status === 'done' ? '#00c9a7' : '#6e56cf';

  return (
    <div style={{ position: 'fixed', bottom: '24px', right: '24px', zIndex: 1000 }}>
      {open && (
        <div style={{ position: 'absolute', bottom: '52px', right: 0, width: '320px', background: 'var(--s2)', border: '1px solid var(--border2)', borderRadius: '10px', boxShadow: '0 12px 40px rgba(0,0,0,0.6)', overflow: 'hidden', animation: 'panel-in 0.18s ease' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderBottom: '1px solid var(--border)', background: 'var(--s1)' }}>
            <span style={{ fontSize: '10px', letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--dim)' }}>Téléchargements</span>
            <span style={{ fontSize: '10px', color: 'var(--dim)' }}>{activeCount > 0 ? `${activeCount} en cours` : 'Terminé'}</span>
          </div>
          {activeJobs.length > 0 && (
            <div style={{ maxHeight: '240px', overflowY: 'auto' }}>
              {activeJobs.map(job => (
                <div key={job.id} style={{ padding: '8px 14px', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Thumb src={job.thumbnail} alt={job.title} size={32} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '11px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{job.title}</div>
                      <div style={{ fontSize: '9px', color: 'var(--dim)', marginTop: '1px' }}>
                        {job.currentTrack ? <span style={{ color: 'var(--accent)' }}>→ {job.currentTrack}</span> : job.artist}
                      </div>
                    </div>
                    <span style={{ fontSize: '10px', color: 'var(--dim)', flexShrink: 0 }}>{job.progress}%</span>
                  </div>
                  <div style={{ marginTop: '5px', height: '2px', background: 'var(--border)', borderRadius: '1px', overflow: 'hidden' }}>
                    <div style={{ width: `${job.progress}%`, height: '100%', background: pc(job), transition: 'width 0.4s ease' }} />
                  </div>
                </div>
              ))}
            </div>
          )}
          {finishedJobs.length > 0 && (
            <div style={{ maxHeight: '160px', overflowY: 'auto' }}>
              {finishedJobs.slice(0, 5).map(job => (
                <div key={job.id} style={{ padding: '7px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '8px', opacity: 0.7 }}>
                  <Thumb src={job.thumbnail} alt={job.title} size={28} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{job.title}</div>
                  </div>
                  <StatusBadge status={job.status} />
                </div>
              ))}
              {finishedJobs.length > 5 && (
                <div style={{ padding: '6px 14px', fontSize: '10px', color: 'var(--dim)', textAlign: 'center' }}>+{finishedJobs.length - 5} autres</div>
              )}
            </div>
          )}
        </div>
      )}
      <button onClick={() => setOpen(o => !o)} style={{ width: 44, height: 44, background: activeCount > 0 ? 'var(--accent)' : 'var(--s2)', border: `1px solid ${activeCount > 0 ? 'var(--accent)' : 'var(--border2)'}`, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: activeCount > 0 ? '0 0 16px rgba(110,86,207,0.5)' : '0 4px 12px rgba(0,0,0,0.4)', transition: 'all 0.2s', position: 'relative' }}>
        <span style={{ fontSize: '16px', color: '#fff' }}>{open ? '✕' : '↓'}</span>
        {activeCount > 0 && !open && (
          <span style={{ position: 'absolute', top: -4, right: -4, background: '#ffd93d', color: '#000', borderRadius: '50%', width: 18, height: 18, fontSize: '9px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{activeCount}</span>
        )}
        {activeCount > 0 && (
          <svg style={{ position: 'absolute', inset: -2, width: 48, height: 48, transform: 'rotate(-90deg)' }} viewBox="0 0 48 48">
            <circle cx="24" cy="24" r="21" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="2" />
            <circle cx="24" cy="24" r="21" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="2"
              strokeDasharray={`${2 * Math.PI * 21}`}
              strokeDashoffset={`${2 * Math.PI * 21 * (1 - globalProgress / 100)}`}
              strokeLinecap="round" style={{ transition: 'stroke-dashoffset 0.5s ease' }} />
          </svg>
        )}
      </button>
    </div>
  );
}


// ─── QueueCard ────────────────────────────────────────────────────────────────

function QueueCard({ job, onCancel, onRetry }: { job: DownloadJob; onCancel: (id: string) => void; onRetry: (id: string) => void }) {
  const isActive    = ['queued','downloading','processing'].includes(job.status);
  const isRetryable = ['error','cancelled'].includes(job.status);
  const pc = job.status === 'processing' ? '#ffd93d' : job.status === 'done' ? '#00c9a7' : '#6e56cf';
  return (
    <div style={{
      background: 'var(--s1)',
      border: `1px solid ${['error','cancelled'].includes(job.status) ? 'rgba(255,107,107,0.3)' : job.status === 'done' ? 'rgba(0,201,167,0.2)' : 'var(--border)'}`,
      borderRadius: '5px', padding: '10px 12px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <Thumb src={job.thumbnail} alt={job.title} size={40} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '3px' }}>
            <StatusBadge status={job.status} />
            <span style={{ fontSize: '12px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{job.title}</span>
          </div>
          <div style={{ fontSize: '10px', color: 'var(--dim)' }}>
            {job.artist}
            {job.currentTrack && <span style={{ color: 'var(--accent)', marginLeft: '6px' }}>→ {job.currentTrack}</span>}
            {job.outputPath && job.status === 'done' && <span style={{ color: '#00c9a7', marginLeft: '6px' }}>✓ {job.outputPath}</span>}
            {job.error && <span style={{ color: '#ff6b6b', marginLeft: '6px' }}>{job.error}</span>}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {isActive && (
            <>
              <span style={{ fontSize: '11px', color: 'var(--dim)' }}>{job.progress}%</span>
              <button onClick={() => onCancel(job.id)} style={{ background: 'transparent', border: '1px solid rgba(255,107,107,0.4)', borderRadius: '3px', color: '#ff6b6b', fontSize: '10px', padding: '2px 7px', cursor: 'pointer' }}>✕</button>
            </>
          )}
          {isRetryable && (
            <button onClick={() => onRetry(job.id)} style={{ background: 'transparent', border: '1px solid rgba(110,86,207,0.4)', borderRadius: '3px', color: 'var(--accent)', fontSize: '10px', padding: '2px 7px', cursor: 'pointer' }}>↺ Retry</button>
          )}
        </div>
      </div>
      {isActive && <ProgressBar value={job.progress} color={pc} />}
    </div>
  );
}

// ─── Breadcrumb ───────────────────────────────────────────────────────────────

function Breadcrumb({ steps, onBack }: { steps: string[]; onBack: () => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '14px', fontSize: '11px', color: 'var(--dim)' }}>
      <button onClick={onBack} style={{ background: 'transparent', border: '1px solid var(--border)', borderRadius: '4px', color: 'var(--dim)', padding: '3px 8px', fontSize: '10px', cursor: 'pointer', transition: 'all 0.15s' }}
        onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.color = 'var(--accent)'; }}
        onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--dim)'; }}
      >← Retour</button>
      {steps.map((s, i) => (
        <span key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {i > 0 && <span style={{ opacity: 0.4 }}>›</span>}
          <span style={{ color: i === steps.length - 1 ? 'var(--text)' : 'var(--dim)' }}>{s}</span>
        </span>
      ))}
    </div>
  );
}

// ─── Track Hover Tooltip ──────────────────────────────────────────────────────

function TrackTooltip({ browseId, albumTracks, loadAlbumTracks }: {
  browseId: string; albumTracks: Record<string, TrackItem[]>; loadAlbumTracks: (id: string) => void;
}) {
  useEffect(() => { loadAlbumTracks(browseId); }, [browseId]);
  const tracks = albumTracks[browseId];
  return (
    <div style={{
      position: 'absolute', right: 'calc(100% + 8px)', top: '50%', transform: 'translateY(-50%)',
      background: 'var(--s2)', border: '1px solid var(--border2)', borderRadius: '6px',
      padding: '8px 0', zIndex: 500, minWidth: '220px', maxWidth: '280px',
      boxShadow: '0 8px 32px rgba(0,0,0,0.6)', animation: 'fade-in 0.15s ease', pointerEvents: 'none',
    }}>
      {!tracks ? (
        <div style={{ padding: '8px 12px', fontSize: '11px', color: 'var(--dim)' }}>Chargement...</div>
      ) : tracks.slice(0, 8).map((t, i) => (
        <div key={i} style={{ display: 'flex', gap: '8px', padding: '4px 12px', fontSize: '11px', alignItems: 'center' }}>
          <span style={{ color: 'var(--dim)', fontSize: '9px', width: '14px', textAlign: 'right', flexShrink: 0 }}>{t.trackNumber || i + 1}</span>
          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#c0c0d8' }}>{t.title}</span>
          <span style={{ color: 'var(--dim)', fontSize: '9px', flexShrink: 0 }}>{t.duration}</span>
        </div>
      ))}
      {tracks && tracks.length > 8 && <div style={{ padding: '4px 12px', fontSize: '10px', color: 'var(--dim)' }}>+{tracks.length - 8} titres</div>}
    </div>
  );
}

// ─── Play Button ──────────────────────────────────────────────────────────────

function PlayBtn({ onClick }: { onClick: (e: React.MouseEvent) => void }) {
  return (
    <button onClick={onClick} style={{
      background: 'transparent', border: '1px solid var(--border2)',
      borderRadius: '3px', color: 'var(--dim)', fontSize: '11px',
      padding: '3px 8px', cursor: 'pointer', transition: 'all 0.15s', flexShrink: 0,
    }}
      onMouseEnter={e => { e.currentTarget.style.borderColor = '#00c9a7'; e.currentTarget.style.color = '#00c9a7'; }}
      onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border2)'; e.currentTarget.style.color = 'var(--dim)'; }}
    >▶</button>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function Home() {
  const [query, setQuery]           = useState('');
  const [searchType, setSearchType] = useState<SearchType>('songs');
  const [results, setResults]       = useState<SearchResult[]>([]);
  const [enriched, setEnriched]     = useState<EnrichedQuery | null>(null);
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState('');
  const [jobs, setJobs]             = useState<DownloadJob[]>([]);
  const [activeTab, setActiveTab]   = useState<'search' | 'queue'>('search');
  const [expandedAlbum, setExpandedAlbum] = useState<string | null>(null);
  const [albumTracks, setAlbumTracks]     = useState<Record<string, TrackItem[]>>({});
  const [downloading, setDownloading]     = useState<Set<string>>(new Set());
  const [viewMode, setViewMode]           = useState<ViewMode>('list');
  const [hoveredId, setHoveredId]         = useState<string | null>(null);
  const [preview, setPreview]             = useState<PreviewItem | null>(null);
  const [playlist, setPlaylist]           = useState<PlaylistData | null>(null);

  const [history, setHistory]           = useState<string[]>([]);
  const [showHistory, setShowHistory]   = useState(false);
  const [inputFocused, setInputFocused] = useState(false);

  const [libAlbums, setLibAlbums]       = useState<string[]>([]);
  const [stats, setStats]               = useState<StatsData | null>(null);
  const [reco, setReco]                 = useState<ArtistSuggestion[]>([]);
  const [recoLoading, setRecoLoading]   = useState(false);
  const [recoBasedOn, setRecoBasedOn]   = useState<string[]>([]);
  const [libArtists, setLibArtists]     = useState<string[]>([]);
  const [libAlbumNames, setLibAlbumNames] = useState<string[]>([]);
  const [libStats, setLibStats]   = useState<LibStats>({ artists: 0, albums: 0, tracks: 0 });

  const [artistView, setArtistView]       = useState<{ name: string; browseId: string } | null>(null);
  const [artistAlbums, setArtistAlbums]   = useState<SearchResult[]>([]);
  const [artistLoading, setArtistLoading] = useState(false);
  const [bulkQueuing, setBulkQueuing]     = useState(false);


  // Autocomplete
  const [suggestions, setSuggestions]       = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [sugLoading, setSugLoading]         = useState(false);
  const sugTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const inputRef   = useRef<HTMLInputElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);


  useEffect(() => {
    const fetchStats = () => {
      fetch('/api/stats').then(r => r.json()).then(d => setStats(d)).catch(() => {});
    };
    fetchStats();
    const interval = setInterval(fetchStats, 5000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const es = new EventSource('/api/status');
    es.onmessage = (e) => { try { setJobs(JSON.parse(e.data)); } catch {} };
    return () => es.close();
  }, []);

  useEffect(() => { setHistory(loadHistory()); }, []);

  useEffect(() => {
    // Suggestions personnalisées
    setRecoLoading(true);
    fetch('/api/reco').then(r => r.json()).then(d => {
      setReco(d.suggestions || []);
      setRecoBasedOn(d.basedOn || []);
    }).catch(() => {}).finally(() => setRecoLoading(false));

    fetch('/api/library').then(r => r.json()).then(d => {
      if (d.albumsNorm)  setLibAlbums(d.albumsNorm);
      if (d.artistsNorm) setLibArtists(d.artistsNorm);
      if (d.albums)      setLibAlbumNames(d.albums);
      if (d.stats)       setLibStats(d.stats);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (historyRef.current && !historyRef.current.contains(e.target as Node) &&
          inputRef.current && !inputRef.current.contains(e.target as Node)) {
        setShowHistory(false);
      }
    };
    document.addEventListener('mousedown', h);
    // Ferme aussi les suggestions
    const closeSug = (e: MouseEvent) => {
      if (inputRef.current && !inputRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', closeSug);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('mousedown', closeSug); };
  }, []);

  const doSearch = useCallback(async (overrideQuery?: string, overrideType?: SearchType) => {
    const q = overrideQuery ?? query;
    if (!q.trim()) return;
    const type = overrideType ?? searchType;
    setShowHistory(false); setLoading(true); setError(''); setResults([]);
    setEnriched(null); setExpandedAlbum(null); setArtistView(null); setPlaylist(null);
    saveHistory(q.trim()); setHistory(loadHistory());
    try {
      const res  = await fetch(`/api/search?q=${encodeURIComponent(q)}&type=${type}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      if (data.isPlaylist && data.playlist) {
        setPlaylist(data.playlist);
      } else {
        setResults(data.results || []);
        setEnriched(data.enriched || null);
      }
    } catch (e) { setError(String(e)); }
    finally { setLoading(false); }
  }, [query, searchType]);

  const handleTypeChange = (t: SearchType) => { setSearchType(t); if (query.trim()) doSearch(query, t); };
  const handleKeyDown = (e: React.KeyboardEvent) => { if (e.key === 'Enter') doSearch(); if (e.key === 'Escape') setShowHistory(false); };

  // Récupère suggestions YouTube + filtre bibliothèque locale
  const fetchSuggestions = (val: string) => {
    if (sugTimerRef.current) clearTimeout(sugTimerRef.current);
    if (val.trim().length < 2) { setSuggestions([]); setShowSuggestions(false); return; }

    // Suggestions locales immédiates (artistes + albums)
    const q = val.toLowerCase();
    const localArtists = libArtists.filter(a => a.toLowerCase().includes(q)).slice(0, 3);
    const localAlbums  = libAlbumNames.filter(a => a.toLowerCase().includes(q)).slice(0, 2);
    const localSugs = [
      ...localArtists.map(a => '📚 ' + a),
      ...localAlbums.map(a  => '💿 ' + a),
    ];
    if (localSugs.length > 0) { setSuggestions(localSugs); setShowSuggestions(true); }

    // Suggestions YouTube après 400ms
    sugTimerRef.current = setTimeout(async () => {
      setSugLoading(true);
      try {
        const res  = await fetch('/api/suggestions?q=' + encodeURIComponent(val));
        const data = await res.json();
        const ytSugs = (data.suggestions || []).slice(0, 5).map((s: string) => '🎵 ' + s);
        setSuggestions([...localSugs, ...ytSugs].slice(0, 8));
        setShowSuggestions(true);
      } catch {}
      finally { setSugLoading(false); }
    }, 400);
  };

  const selectHistory = (h: string) => { setQuery(h); setShowHistory(false); doSearch(h); };

  const openArtist = async (item: SearchResult) => {
    if (!item.browseId) return;
    setArtistView({ name: item.name || 'Artiste', browseId: item.browseId });
    setArtistLoading(true); setArtistAlbums([]);
    try {
      const res = await fetch(`/api/search?artistId=${item.browseId}`);
      const data = await res.json();
      setArtistAlbums(data.albums || []);
    } catch { setArtistAlbums([]); }
    finally { setArtistLoading(false); }
  };

  const closeArtist = () => { setArtistView(null); setArtistAlbums([]); };

  const enqueueAllAlbums = async () => {
    if (!artistAlbums.length || bulkQueuing) return;
    setBulkQueuing(true);
    for (const album of artistAlbums) { await enqueue(album); await new Promise(r => setTimeout(r, 300)); }
    setBulkQueuing(false);
  };

  const loadAlbumTracks = useCallback(async (browseId: string) => {
    if (albumTracks[browseId]) return;
    try {
      const res  = await fetch(`/api/search?browseId=${browseId}`);
      const data = await res.json();
      if (data.tracks) setAlbumTracks(prev => ({ ...prev, [browseId]: data.tracks.tracks || [] }));
    } catch {}
  }, [albumTracks]);

  const enqueue = async (item: SearchResult) => {
    const key = item.videoId || item.browseId || '';
    if (downloading.has(key)) return;
    setDownloading(prev => new Set(prev).add(key));
    let tracks = undefined;
    if (item.type === 'album' && item.browseId) {
      try {
        const res  = await fetch(`/api/search?browseId=${item.browseId}`);
        const data = await res.json();
        tracks = data.tracks?.tracks || [];
      } catch {}
    }
    try {
      const res = await fetch('/api/download', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: item.type === 'album' ? 'album' : 'track',
          videoId: item.videoId, browseId: item.browseId,
          title: item.title || item.name, artist: item.artist || item.name,
          album: item.album, thumbnail: item.thumbnail, tracks,
        }),
      });
      const data = await res.json();
      if (!res.ok && res.status !== 409) alert(data.error || 'Erreur');
    } finally {
      setDownloading(prev => { const s = new Set(prev); s.delete(key); return s; });
    }
  };

  const cancelJob = async (id: string) => { await fetch(`/api/download?id=${id}`, { method: 'DELETE' }); };
  const retryJob  = async (id: string) => { await fetch(`/api/download?id=${id}`, { method: 'PATCH' }); };

  const isInLibrary = (item: SearchResult): boolean => {
    const title = normalizeStr(item.title || item.name || '');
    if (!title) return false;

    for (const lib of libAlbums) {
      // Match exact
      if (lib === title) return true;
      // Match partiel (éditions, remasters) — seulement si assez long
      if (lib.length >= 8 && title.length >= 8) {
        // L'un commence par l'autre (ex: "ok computer" vs "ok computer oknotok")
        if (title.startsWith(lib) || lib.startsWith(title)) return true;
        // Similarité : un contient l'autre à 80%+
        const shorter = lib.length < title.length ? lib : title;
        const longer  = lib.length < title.length ? title : lib;
        if (longer.includes(shorter) && shorter.length / longer.length > 0.75) return true;
      }
    }
    return false;
  };

  // Retourne un label plus précis sur le statut en bibliothèque
  const getLibraryStatus = (item: SearchResult): 'none' | 'exact' | 'similar' => {
    const title = normalizeStr(item.title || item.name || '');
    if (!title) return 'none';
    for (const lib of libAlbums) {
      if (lib === title) return 'exact';
      if (lib.length >= 8 && title.length >= 8) {
        if (title.startsWith(lib) || lib.startsWith(title)) return 'similar';
        const shorter = lib.length < title.length ? lib : title;
        const longer  = lib.length < title.length ? title : lib;
        if (longer.includes(shorter) && shorter.length / longer.length > 0.75) return 'similar';
      }
    }
    return 'none';
  };

  const openPreview = (item: SearchResult, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!item.videoId) return;
    setPreview({ videoId: item.videoId, title: item.title || item.name || '', artist: item.artist, thumbnail: item.thumbnail });
  };

  const activeJobs     = jobs.filter(j => ['queued','downloading','processing'].includes(j.status));
  const finishedJobs   = jobs.filter(j => ['done','error','cancelled'].includes(j.status));
  const globalProgress = activeJobs.length > 0 ? Math.round(activeJobs.reduce((s, j) => s + j.progress, 0) / activeJobs.length) : 0;
  const currentJob     = activeJobs.find(j => j.status === 'downloading' || j.status === 'processing');
  const typeLabels: Record<SearchType, string> = { songs: 'Titres', albums: 'Albums', artists: 'Artistes' };
  const showHistoryDropdown = inputFocused && showHistory && history.length > 0;

  const groupedFinished = finishedJobs.reduce<Record<string, DownloadJob[]>>((acc, job) => {
    const k = job.artist || 'Inconnu';
    if (!acc[k]) acc[k] = [];
    acc[k].push(job);
    return acc;
  }, {});

  // ── Album grid card ────────────────────────────────────────────────────────
  const AlbumGridCard = ({ item }: { item: SearchResult }) => {
    const key      = item.videoId || item.browseId || '';
    const isQueued = downloading.has(key);
    const inLib    = isInLibrary(item);
    const [hov, setHov] = useState(false);
    return (
      <div style={{ position: 'relative' }}
        onMouseEnter={() => { setHov(true); if (item.browseId) loadAlbumTracks(item.browseId); }}
        onMouseLeave={() => setHov(false)}>
        <div style={{
          background: 'var(--s1)', border: `1px solid ${hov ? 'var(--accent)' : 'var(--border)'}`,
          borderRadius: '6px', overflow: 'hidden', cursor: 'pointer',
          transition: 'border-color 0.18s, transform 0.18s',
          transform: hov ? 'translateY(-2px)' : 'none',
        }}>
          <div style={{ position: 'relative' }}>
            <Thumb src={item.thumbnail} alt={item.title || ''} size={160} />
            {inLib && <div style={{ position: 'absolute', top: 6, right: 6, background: '#00c9a7', borderRadius: '50%', width: 18, height: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', color: '#000', fontWeight: 700 }}>✓</div>}
            {hov && (
              <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                <button onClick={e => { e.stopPropagation(); enqueue(item); }} disabled={isQueued} style={{ background: 'var(--accent)', border: 'none', borderRadius: '50%', width: 40, height: 40, fontSize: '16px', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>↓</button>
              </div>
            )}
          </div>
          <div style={{ padding: '8px 10px' }}>
            <div style={{ fontSize: '11px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: inLib ? '#00c9a7' : 'var(--text)' }}>{item.title}</div>
            <div style={{ fontSize: '10px', color: 'var(--dim)', marginTop: '2px' }}>{item.year || item.artist}</div>
          </div>
        </div>
        {hov && item.browseId && albumTracks[item.browseId] && (
          <TrackTooltip browseId={item.browseId} albumTracks={albumTracks} loadAlbumTracks={loadAlbumTracks} />
        )}
      </div>
    );
  };

  // ── Result list ────────────────────────────────────────────────────────────
  const renderResultList = (list: SearchResult[]) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
      {list.map((item, idx) => {
        const key        = item.videoId || item.browseId || String(idx);
        const isExpanded = expandedAlbum === key;
        const trackList  = item.browseId ? albumTracks[item.browseId] : null;
        const isQueued   = downloading.has(key);
        const inLib      = isInLibrary(item);
        const isHovered  = hoveredId === key;
        return (
          <div key={key}
            onMouseEnter={() => setHoveredId(key)}
            onMouseLeave={() => setHoveredId(null)}
            style={{ position: 'relative' }}>
            <div
              className={`result-row${isExpanded ? ' expanded' : ''}`}
              style={{ cursor: item.type === 'album' || item.type === 'artist' ? 'pointer' : 'default' }}
              onClick={() => {
                if (item.type === 'artist') { openArtist(item); return; }
                if (item.type === 'album' && item.browseId) { setExpandedAlbum(isExpanded ? null : key); loadAlbumTracks(item.browseId); }
              }}
            >
              <div style={{ position: 'relative', flexShrink: 0 }}>
                <Thumb src={item.thumbnail} alt={item.title || item.name || ''} size={44} />
                {inLib && <LibBadge />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="result-title" style={{ color: inLib ? '#00c9a7' : undefined }}>{item.title || item.name}</div>
                <div className="result-meta">
                  {item.type === 'artist'
                    ? <span style={{ color: 'var(--accent)', fontSize: '9px' }}>Voir les albums →</span>
                    : [item.artist, item.year, item.duration, item.trackCount ? `${item.trackCount} titres` : null].filter(Boolean).join(' · ')
                  }
                  {item.type !== 'artist' && getLibraryStatus(item) === 'exact' && <span style={{ color: '#00c9a7', marginLeft: '6px', fontSize: '9px' }}>· déjà en bibliothèque</span>}
                  {item.type !== 'artist' && getLibraryStatus(item) === 'similar' && <span style={{ color: '#ffd93d', marginLeft: '6px', fontSize: '9px' }}>· version similaire en bibliothèque</span>}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0 }}>
                {item.type === 'album'  && <span className="expand-arrow">{isExpanded ? '▾' : '▸'}</span>}
                {item.type === 'artist' && <span className="expand-arrow" style={{ color: 'var(--accent)' }}>›</span>}
                {/* Bouton préécoute — titres uniquement */}
                {item.type === 'track' && item.videoId && (
                  <PlayBtn onClick={e => openPreview(item, e)} />
                )}
                {item.type !== 'artist' && (
                  <button className={`dl-btn${isQueued ? ' loading' : ''}${inLib ? ' in-lib' : ''}`}
                    onClick={e => { e.stopPropagation(); enqueue(item); }} disabled={isQueued}>
                    {isQueued ? '···' : getLibraryStatus(item) === 'exact' ? '↓ Re-DL' : getLibraryStatus(item) === 'similar' ? '↓ DL (variante)' : '↓ DL'}
                  </button>
                )}
              </div>
            </div>

            {isHovered && item.type === 'album' && item.browseId && albumTracks[item.browseId] && !isExpanded && (
              <TrackTooltip browseId={item.browseId} albumTracks={albumTracks} loadAlbumTracks={loadAlbumTracks} />
            )}

            {isExpanded && item.browseId && (
              <div className="tracks-panel">
                {!trackList ? (
                  <div className="track-row" style={{ color: 'var(--dim)', justifyContent: 'center' }}>Chargement...</div>
                ) : trackList.map((t, ti) => (
                  <div key={`${t.videoId || 'x'}-${ti}`} className="track-row">
                    <span className="track-num">{t.trackNumber || ti + 1}</span>
                    <span className="track-title">{t.title}</span>
                    <span className="track-dur">{t.duration}</span>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      {t.videoId && (
                        <button className="track-dl" style={{ fontSize: '10px', padding: '2px 5px' }}
                          onClick={() => setPreview({ videoId: t.videoId!, title: t.title || '', artist: item.artist, thumbnail: item.thumbnail })}>▶</button>
                      )}
                      {t.videoId && (
                        <button className="track-dl" onClick={() => enqueue({ ...item, type: 'track', videoId: t.videoId, title: t.title, album: item.title })}>↓</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="app-root">
      <DownloadWidget jobs={jobs} />
      {preview && <MiniPlayer item={preview} onClose={() => setPreview(null)} />}

      {/* Header */}
      <header className="app-header" style={{ flexDirection: 'column', padding: 0, gap: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 24px', width: '100%' }}>
          <div>
            <div className="logo" onClick={() => { setQuery(""); setResults([]); setEnriched(null); setPlaylist(null); setArtistView(null); setActiveTab("search"); }} style={{ cursor: "pointer" }}>MusicDL</div>
            <div className="logo-sub">Jellyfin Library Builder</div>
          </div>

          {/* Mini player téléchargement */}
          {currentJob && (
            <div style={{
              flex: 1, margin: '0 24px', background: 'var(--s2)', border: '1px solid var(--border2)',
              borderRadius: '6px', padding: '6px 10px', display: 'flex', alignItems: 'center', gap: '10px',
              animation: 'fade-in 0.2s ease',
            }}>
              <Thumb src={currentJob.thumbnail} alt={currentJob.title} size={28} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '11px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{currentJob.title}</div>
                <div style={{ fontSize: '9px', color: 'var(--dim)', marginTop: '1px' }}>
                  {currentJob.currentTrack ? <span style={{ color: 'var(--accent)' }}>→ {currentJob.currentTrack}</span> : currentJob.artist}
                </div>
              </div>
              <span style={{ fontSize: '10px', color: 'var(--dim)', flexShrink: 0 }}>{currentJob.progress}%</span>
            </div>
          )}

          {/* Nav */}
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {activeJobs.length > 0 && <span className="badge">{activeJobs.length}</span>}
            {(['search','queue'] as const).map(tab => (
              <button key={tab} className={`nav-tab${activeTab === tab ? ' active' : ''}`} onClick={() => setActiveTab(tab)}>
                {tab === 'search' ? 'Recherche' : `File (${jobs.length})`}
              </button>
            ))}
            <a href="/library" style={{background:"transparent",border:"1px solid var(--border)",borderRadius:"4px",color:"var(--dim)",padding:"4px 9px",fontSize:"12px",textDecoration:"none",display:"flex",alignItems:"center",transition:"all 0.15s"}}>💿</a>
            <a href="/settings" style={{
              background: 'transparent', border: '1px solid var(--border)',
              borderRadius: '4px', color: 'var(--dim)', padding: '4px 9px',
              fontSize: '14px', textDecoration: 'none', display: 'flex', alignItems: 'center',
              transition: 'all 0.15s',
            }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--accent)'; (e.currentTarget as HTMLElement).style.color = 'var(--accent)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'; (e.currentTarget as HTMLElement).style.color = 'var(--dim)'; }}
            >⚙</a>
          </div>
        </div>

        {activeJobs.length > 0 && (
          <div style={{ width: '100%', height: '2px', background: 'var(--border)', position: 'relative' }}>
            <div style={{
              position: 'absolute', left: 0, top: 0, height: '100%', width: `${globalProgress}%`,
              background: 'linear-gradient(90deg, var(--accent), #00c9a7)',
              transition: 'width 0.5s ease', boxShadow: '0 0 8px rgba(110,86,207,0.6)',
            }} />
          </div>
        )}
      </header>

      <main className="app-main">

        {/* SEARCH */}
        {activeTab === 'search' && (
          <div className="tab-enter">
            {!query && libStats.albums > 0 && (
              <div style={{ display: 'flex', gap: '12px', marginBottom: '20px', animation: 'fade-in 0.3s ease' }}>
                {[
                  { label: 'Artistes', value: libStats.artists, icon: '👤' },
                  { label: 'Albums',   value: libStats.albums,  icon: '💿' },
                  { label: 'Titres',   value: libStats.tracks,  icon: '♪' },
                ].map(s => (
                  <a key={s.label} href={'/library?view=' + (s.label === 'Artistes' ? 'artists' : s.label === 'Albums' ? 'albums' : 'tracks')} style={{ flex: 1, background: 'var(--s1)', border: '1px solid var(--border)', borderRadius: '6px', padding: '12px 16px', textAlign: 'center', textDecoration: 'none', display: 'block', cursor: 'pointer', transition: 'border-color 0.15s, transform 0.15s' }} onMouseEnter={e=>{(e.currentTarget as HTMLElement).style.borderColor='var(--accent)';(e.currentTarget as HTMLElement).style.transform='translateY(-2px)'}} onMouseLeave={e=>{(e.currentTarget as HTMLElement).style.borderColor='var(--border)';(e.currentTarget as HTMLElement).style.transform='none'}}>
                    <div style={{ fontSize: '20px', marginBottom: '4px' }}>{s.icon}</div>
                    <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>{s.value.toLocaleString()}</div>
                    <div style={{ fontSize: '9px', color: 'var(--dim)', letterSpacing: '0.1em', textTransform: 'uppercase', marginTop: '2px' }}>{s.label}</div>
                  </a>
                ))}
              </div>
            )}


            {/* Stats */}
            {!query && stats && (
              <div style={{ marginBottom: '24px', animation: 'fade-in 0.3s ease' }}>
                {/* Ligne 1 : chiffres clés */}
                <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                  {[
                    { label: "Aujourd'hui", value: stats.today, icon: '↓', color: '#6e56cf' },
                    { label: 'Total DL', value: stats.total, icon: '✓', color: '#00c9a7' },
                    { label: 'En cours', value: stats.activeDownloads, icon: '⟳', color: '#ffd93d' },
                  ].map(s => (
                    <div key={s.label} style={{
                      flex: 1, background: 'var(--s1)', border: '1px solid var(--border)',
                      borderRadius: '6px', padding: '10px 12px',
                      display: 'flex', alignItems: 'center', gap: '10px',
                    }}>
                      <span style={{ fontSize: '18px', color: s.color }}>{s.icon}</span>
                      <div>
                        <div style={{ fontSize: '18px', fontWeight: 700, color: s.color, fontFamily: 'var(--font-mono)', lineHeight: 1 }}>{s.value}</div>
                        <div style={{ fontSize: '9px', color: 'var(--dim)', textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: '2px' }}>{s.label}</div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Ligne 2 : disque + top artistes */}
                <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                  {/* Disque */}
                  <div style={{ flex: 1, background: 'var(--s1)', border: '1px solid var(--border)', borderRadius: '6px', padding: '10px 12px' }}>
                    <div style={{ fontSize: '9px', color: 'var(--dim)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '6px' }}>Stockage musique</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
                      <span style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text)', fontFamily: 'var(--font-mono)' }}>{stats.disk.musicSize}</span>
                      <span style={{ fontSize: '10px', color: 'var(--dim)' }}>/ {stats.disk.total}</span>
                    </div>
                    <div style={{ height: '4px', background: 'var(--border)', borderRadius: '2px', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.min(stats.disk.percent * 3, 100)}%`, height: '100%', background: 'linear-gradient(90deg, #6e56cf, #00c9a7)', borderRadius: '2px', transition: 'width 0.5s ease' }} />
                    </div>
                    <div style={{ fontSize: '9px', color: 'var(--dim)', marginTop: '4px' }}>{stats.disk.percent}% du disque utilisé par la musique</div>
                  </div>

                  {/* Top artistes */}
                  {stats.topArtists.length > 0 && (
                    <div style={{ flex: 1, background: 'var(--s1)', border: '1px solid var(--border)', borderRadius: '6px', padding: '10px 12px' }}>
                      <div style={{ fontSize: '9px', color: 'var(--dim)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '6px' }}>Top artistes téléchargés</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {stats.topArtists.slice(0, 3).map((a, i) => (
                          <div key={a.name} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '9px', color: 'var(--dim)', width: '12px' }}>{i + 1}</span>
                            <div style={{ flex: 1, height: '4px', background: 'var(--border)', borderRadius: '2px', overflow: 'hidden' }}>
                              <div style={{ width: `${Math.round((a.count / stats.topArtists[0].count) * 100)}%`, height: '100%', background: i === 0 ? '#6e56cf' : i === 1 ? '#00c9a7' : '#ffd93d', borderRadius: '2px' }} />
                            </div>
                            <span style={{ fontSize: '10px', color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100px' }}>{a.name}</span>
                            <span style={{ fontSize: '9px', color: 'var(--dim)', flexShrink: 0 }}>{a.count}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>


                {/* Genres */}
                {stats.genresReady && stats.topGenres.length > 0 && (
                  <div style={{ background: 'var(--s1)', border: '1px solid var(--border)', borderRadius: '6px', padding: '10px 12px', marginTop: '8px' }}>
                    <div style={{ fontSize: '9px', color: 'var(--dim)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '10px' }}>Genres de ta bibliothèque</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {stats.topGenres.map((g, i) => {
                        const colors = ['#6e56cf','#00c9a7','#ffd93d','#ff6b6b','#4ecdc4','#ff9f43','#a29bfe','#fd79a8'];
                        const color  = colors[i % colors.length];
                        const pct    = Math.round((g.count / stats.topGenres[0].count) * 100);
                        return (
                          <div key={g.name} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: color, flexShrink: 0 }} />
                            <div style={{ flex: 1, height: '6px', background: 'var(--border)', borderRadius: '3px', overflow: 'hidden' }}>
                              <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: '3px', transition: 'width 0.6s ease' }} />
                            </div>
                            <span style={{ fontSize: '11px', color: 'var(--text)', minWidth: '90px' }}>{g.name}</span>
                            <span style={{ fontSize: '10px', color: 'var(--dim)', flexShrink: 0 }}>{g.count}</span>
                          </div>
                        );
                      })}
                    </div>
                    <div style={{ fontSize: '9px', color: 'var(--dim)', marginTop: '8px' }}>
                      Basé sur l'analyse de ta bibliothèque
                    </div>
                  </div>
                )}
                {!stats.genresReady && (
                  <div style={{ background: 'var(--s1)', border: '1px solid var(--border)', borderRadius: '6px', padding: '10px 12px', marginTop: '8px', fontSize: '10px', color: 'var(--dim)' }}>
                    ⟳ Analyse des genres en cours... Lance <code>python3 scripts/fetch_genres.py &amp;</code> pour accélérer.
                  </div>
                )}

                {/* Historique 30j */}
                {stats.history.some(h => h.count > 0) && (
                  <div style={{ background: 'var(--s1)', border: '1px solid var(--border)', borderRadius: '6px', padding: '10px 12px' }}>
                    <div style={{ fontSize: '9px', color: 'var(--dim)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px' }}>Activité — 30 derniers jours</div>
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height: '40px' }}>
                      {(() => {
                        const maxCount = Math.max(...stats.history.map(h => h.count), 1);
                        return stats.history.map((h, i) => (
                          <div key={h.date} title={`${h.date}: ${h.count} DL`} style={{
                            flex: 1, borderRadius: '2px 2px 0 0',
                            height: h.count === 0 ? '2px' : `${Math.max(Math.round((h.count / maxCount) * 100), 8)}%`,
                            background: h.count === 0 ? 'var(--border)' : `rgba(110,86,207,${0.4 + (h.count / maxCount) * 0.6})`,
                            transition: 'height 0.3s ease',
                            cursor: 'default',
                          }} />
                        ));
                      })()}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
                      <span style={{ fontSize: '9px', color: 'var(--dim)' }}>{stats.history[0]?.date}</span>
                      <span style={{ fontSize: '9px', color: 'var(--dim)' }}>aujourd&apos;hui</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Suggestions personnalisées */}
            {!query && (reco.length > 0 || recoLoading) && (
              <div style={{ marginBottom: '28px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <div>
                    <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text)', letterSpacing: '-0.01em' }}>Suggestions du jour</div>
                    {recoBasedOn.length > 0 && (
                      <div style={{ fontSize: '10px', color: 'var(--dim)', marginTop: '2px' }}>
                        Basé sur : {recoBasedOn.slice(0, 3).join(', ')}
                      </div>
                    )}
                  </div>
                  <button onClick={() => {
                    setReco([]); setRecoLoading(true);
                    fetch('/api/reco?refresh=1').then(r => r.json()).then(d => {
                      setReco(d.suggestions || []); setRecoBasedOn(d.basedOn || []);
                    }).finally(() => setRecoLoading(false));
                  }} style={{
                    background: 'none', border: '1px solid var(--border)', borderRadius: '4px',
                    color: 'var(--dim)', fontSize: '10px', padding: '3px 8px', cursor: 'pointer',
                    transition: 'all 0.15s',
                  }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--accent)'; (e.currentTarget as HTMLElement).style.color = 'var(--accent)'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'; (e.currentTarget as HTMLElement).style.color = 'var(--dim)'; }}
                  >↺ Rafraîchir</button>
                </div>
                <div style={{
                  display: 'flex', gap: '12px',
                  overflowX: 'auto', paddingBottom: '12px',
                  scrollSnapType: 'x mandatory',
                  WebkitOverflowScrolling: 'touch',
                  msOverflowStyle: "auto", scrollbarWidth: "thin", scrollbarColor: 'var(--accent) var(--s2)',
                  perspective: '800px',
                }}>
                  {recoLoading && reco.length === 0
                    ? [...Array(6)].map((_, i) => (
                        <div key={i} style={{
                          minWidth: 140, maxWidth: 140, flexShrink: 0, borderRadius: '10px',
                          background: 'var(--s1)', overflow: 'hidden',
                          opacity: 1 - i * 0.12, animation: 'pulse 1.4s ease-in-out infinite',
                          scrollSnapAlign: 'start',
                        }}>
                          <div style={{ aspectRatio: '1', background: 'var(--s2)' }} />
                          <div style={{ padding: '10px', height: 52 }} />
                        </div>
                      ))
                    : reco.map((artist, i) => (
                        <div key={artist.browseId || i}
                          onClick={() => {
                            setQuery(artist.title);
                            openArtist({ type: 'artist', name: artist.title, browseId: artist.browseId, thumbnail: artist.thumbnail });
                          }}
                          style={{
                            minWidth: 140, maxWidth: 140, flexShrink: 0, borderRadius: '10px',
                            background: 'var(--s1)', border: '1px solid var(--border)',
                            overflow: 'hidden', cursor: 'pointer',
                            scrollSnapAlign: 'start',
                            transition: 'transform 0.25s cubic-bezier(.22,.68,0,1.2), box-shadow 0.25s, border-color 0.2s',
                            transformStyle: 'preserve-3d',
                          }}
                          onMouseEnter={e => {
                            const el = e.currentTarget as HTMLElement;
                            el.style.transform = 'translateY(-6px) rotateX(4deg) scale(1.03)';
                            el.style.boxShadow = '0 16px 40px rgba(110,86,207,0.3)';
                            el.style.borderColor = 'var(--accent)';
                          }}
                          onMouseLeave={e => {
                            const el = e.currentTarget as HTMLElement;
                            el.style.transform = 'translateY(0) rotateX(0) scale(1)';
                            el.style.boxShadow = 'none';
                            el.style.borderColor = 'var(--border)';
                          }}
                        >
                          <div style={{ aspectRatio: '1', background: 'linear-gradient(135deg,#1a1a2e,#2a2a40)', overflow: 'hidden', position: 'relative' }}>
                            {artist.thumbnail
                              ? <img src={artist.thumbnail} alt={artist.title} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                              : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '36px' }}>👤</div>
                            }
                            <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '40%', background: 'linear-gradient(transparent, rgba(10,10,20,0.7))' }} />
                          </div>
                          <div style={{ padding: '10px 12px' }}>
                            <div style={{ fontSize: '12px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text)' }}>{artist.title}</div>
                            {artist.subscribers && (
                              <div style={{ fontSize: '10px', color: 'var(--dim)', marginTop: '2px' }}>{artist.subscribers} abonn.</div>
                            )}
                            <div style={{ fontSize: '9px', color: 'var(--accent)', marginTop: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              ✦ {artist.basedOn}
                            </div>
                          </div>
                        </div>
                      ))
                  }
                </div>
              </div>
            )}


            {/* Search bar */}
            <div style={{ marginBottom: '8px', position: 'relative' }}>
              <div className="search-wrap">
                <span className="search-icon">⌕</span>
                <input ref={inputRef} className="search-input" value={query}
                  onChange={e => {
                    const val = e.target.value;
                    setQuery(val);
                    setShowHistory(true);
                    if (!val.trim()) { setSuggestions([]); setShowSuggestions(false); }
                    else fetchSuggestions(val);
                  }}
                  onKeyDown={handleKeyDown}
                  onFocus={() => { setInputFocused(true); setShowHistory(true); if (query.trim().length >= 2) fetchSuggestions(query); }}
                  onBlur={() => setInputFocused(false)}
                  placeholder="Artiste, album, titre..." />
                {query && (
                  <button
                    style={{ background: 'none', border: 'none', color: 'var(--dim)', fontSize: '14px', cursor: 'pointer', padding: '0 4px' }}
                    onClick={() => { setQuery(''); setResults([]); setEnriched(null); setSuggestions([]); setShowSuggestions(false); inputRef.current?.focus(); }}>✕</button>
                )}
                <button className="search-btn" onClick={() => doSearch()} disabled={loading}>{loading ? '···' : 'GO'}</button>
              </div>

              {showHistoryDropdown && !(query.trim().length >= 2 && suggestions.length > 0) && (
                <div ref={historyRef} style={{
                  position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 200,
                  background: 'var(--s2)', border: '1px solid var(--border2)',
                  borderTop: 'none', borderRadius: '0 0 6px 6px',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.4)', overflow: 'hidden',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 12px', borderBottom: '1px solid var(--border)' }}>
                    <span style={{ fontSize: '9px', letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--dim)' }}>Recherches récentes</span>
                    <button onMouseDown={() => { clearHistory(); setHistory([]); setShowHistory(false); setSuggestions([]); setShowSuggestions(false); }} style={{ background: 'none', border: 'none', color: 'var(--dim)', fontSize: '9px', cursor: 'pointer' }}>Effacer</button>
                  </div>
                  {history.map((h, i) => (
                    <div key={i} onMouseDown={() => selectHistory(h)}
                      style={{ padding: '8px 12px', fontSize: '12px', cursor: 'pointer', borderBottom: i < history.length - 1 ? '1px solid var(--border)' : 'none', display: 'flex', alignItems: 'center', gap: '8px' }}
                      onMouseEnter={e => (e.currentTarget.style.background = '#1e1e2e')}
                      onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                    >
                      <span style={{ color: 'var(--dim)', fontSize: '11px' }}>⟳</span>
                      <span>{h}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Dropdown autocomplete */}
              {query.trim().length >= 2 && showSuggestions && suggestions.length > 0 && (
                <div style={{
                  position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 201,
                  background: 'var(--s2)', border: '1px solid var(--border2)',
                  borderTop: 'none', borderRadius: '0 0 6px 6px',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.4)', overflow: 'hidden',
                }}>
                  {sugLoading && (
                    <div style={{ padding: '6px 12px', fontSize: '9px', color: 'var(--dim)', letterSpacing: '0.08em' }}>
                      Chargement suggestions YouTube...
                    </div>
                  )}
                  {suggestions.map((s, i) => {
                    const isLocal = s.startsWith('📚') || s.startsWith('💿');
                    const label   = s.slice(2).trim();
                    return (
                      <div key={i}
                        onMouseDown={() => {
                          setQuery(label);
                          setShowSuggestions(false);
                          setSuggestions([]);
                          doSearch(label);
                        }}
                        style={{
                          padding: '8px 12px', fontSize: '12px', cursor: 'pointer',
                          borderBottom: i < suggestions.length - 1 ? '1px solid var(--border)' : 'none',
                          display: 'flex', alignItems: 'center', gap: '8px',
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = '#1e1e2e')}
                        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                      >
                        <span style={{ fontSize: '12px', flexShrink: 0 }}>{s.slice(0,2)}</span>
                        <span style={{ flex: 1 }}>{label}</span>
                        {isLocal && <span style={{ fontSize: '9px', color: 'var(--accent)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>bibliothèque</span>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div className="type-row" style={{ margin: 0 }}>
                {(['songs','albums','artists'] as SearchType[]).map(t => (
                  <button key={t} className={`type-pill${searchType === t ? ' active' : ''}`} onClick={() => handleTypeChange(t)}>{typeLabels[t]}</button>
                ))}
              </div>
              {results.length > 0 && searchType === 'albums' && (
                <div style={{ display: 'flex', gap: '4px' }}>
                  {(['list','grid'] as ViewMode[]).map(m => (
                    <button key={m} onClick={() => setViewMode(m)} style={{
                      background: viewMode === m ? 'var(--accent-dim)' : 'transparent',
                      border: `1px solid ${viewMode === m ? 'var(--accent)' : 'var(--border)'}`,
                      borderRadius: '4px', color: viewMode === m ? 'var(--accent)' : 'var(--dim)',
                      padding: '3px 8px', fontSize: '12px', cursor: 'pointer',
                    }}>{m === 'list' ? '☰' : '⊞'}</button>
                  ))}
                </div>
              )}
            </div>

            {enriched && !artistView && (
              <div className="intent-bar">
                <span style={{ fontSize: '13px' }}>✦</span>
                <span style={{ opacity: 0.55 }}>Claude →</span>
                <span>{enriched.intent}</span>
                {enriched.tips && <span style={{ opacity: 0.55 }}> — {enriched.tips}</span>}
              </div>
            )}

            {error && <div className="error-bar">⚠ {error}</div>}

            {/* Vue Playlist */}
            {playlist && !loading && (
              <div className="tab-enter">
                <div style={{ background: 'var(--accent-dim)', border: '1px solid rgba(110,86,207,0.3)', borderRadius: '8px', padding: '16px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '14px' }}>
                  {playlist.thumbnail && (
                    <img src={playlist.thumbnail} alt={playlist.title} style={{ width: 64, height: 64, borderRadius: '6px', objectFit: 'cover', flexShrink: 0 }} />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '9px', color: 'var(--accent)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '4px' }}>Playlist</div>
                    <div style={{ fontSize: '16px', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{playlist.title}</div>
                    <div style={{ fontSize: '11px', color: 'var(--dim)', marginTop: '2px' }}>{playlist.tracks.length} titres</div>
                  </div>
                  <button
                    onClick={async () => {
                      for (const t of playlist.tracks) {
                        if (!t.videoId) continue;
                        await enqueue({ type: 'track', videoId: t.videoId, title: t.title, artist: t.artist, album: t.album, thumbnail: t.thumbnail });
                        await new Promise(r => setTimeout(r, 200));
                      }
                    }}
                    style={{ background: 'var(--accent)', border: 'none', borderRadius: '6px', color: '#fff', fontSize: '11px', letterSpacing: '0.08em', textTransform: 'uppercase', padding: '8px 14px', cursor: 'pointer', flexShrink: 0 }}
                  >↓ DL tout ({playlist.tracks.length})</button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {playlist.tracks.map((t, i) => (
                    <div key={t.videoId || i} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 10px', background: 'var(--s1)', border: '1px solid var(--border)', borderRadius: '5px', transition: 'border-color 0.15s' }}
                      onMouseEnter={e => (e.currentTarget as HTMLElement).style.borderColor = 'var(--border2)'}
                      onMouseLeave={e => (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'}
                    >
                      <span style={{ fontSize: '10px', color: 'var(--dim)', width: '20px', textAlign: 'right', flexShrink: 0 }}>{t.trackNumber || i + 1}</span>
                      {t.thumbnail && <img src={t.thumbnail} alt="" style={{ width: 32, height: 32, borderRadius: '3px', objectFit: 'cover', flexShrink: 0 }} />}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '12px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</div>
                        <div style={{ fontSize: '10px', color: 'var(--dim)', marginTop: '1px' }}>{t.artist}{t.album ? ` · ${t.album}` : ''}</div>
                      </div>
                      <div style={{ display: 'flex', gap: '5px', flexShrink: 0 }}>
                        {t.videoId && <PlayBtn onClick={e => { e.stopPropagation(); setPreview({ videoId: t.videoId, title: t.title, artist: t.artist, thumbnail: t.thumbnail }); }} />}
                        {t.videoId && (
                          <button className="dl-btn" onClick={() => enqueue({ type: 'track', videoId: t.videoId, title: t.title, artist: t.artist, album: t.album, thumbnail: t.thumbnail })}>↓ DL</button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(loading || artistLoading) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {[...Array(5)].map((_, i) => <div key={i} className="skeleton" style={{ opacity: 1 - i * 0.15 }} />)}
              </div>
            )}

            {!loading && !artistLoading && artistView && (
              <div className="tab-enter">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                  <Breadcrumb steps={['Résultats', artistView.name, 'Albums']} onBack={closeArtist} />
                  {artistAlbums.length > 0 && (
                    <button onClick={enqueueAllAlbums} disabled={bulkQueuing} style={{ background: bulkQueuing ? 'var(--accent-dim)' : 'var(--accent)', border: 'none', borderRadius: '4px', color: '#fff', fontSize: '10px', letterSpacing: '0.08em', textTransform: 'uppercase', padding: '5px 12px', cursor: bulkQueuing ? 'wait' : 'pointer', flexShrink: 0 }}>
                      {bulkQueuing ? '···' : `↓ DL tous (${artistAlbums.length})`}
                    </button>
                  )}
                </div>
                {artistAlbums.length === 0
                  ? <div className="empty-state">Aucun album trouvé.</div>
                  : <>
                      <div className="results-label">{artistAlbums.length} albums</div>
                      {viewMode === 'grid'
                        ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '12px' }}>{artistAlbums.map((item, i) => <AlbumGridCard key={item.browseId || i} item={item} />)}</div>
                        : renderResultList(artistAlbums)
                      }
                    </>
                }
              </div>
            )}

            {!loading && !artistLoading && !artistView && results.length > 0 && (
              <>
                <div className="results-label">{results.length} résultats</div>
                {viewMode === 'grid' && searchType === 'albums'
                  ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '12px' }}>{results.map((item, i) => <AlbumGridCard key={item.browseId || i} item={item} />)}</div>
                  : renderResultList(results)
                }
              </>
            )}

            {!loading && !artistLoading && !artistView && results.length === 0 && query && !error && !playlist && (
              <div className="empty-state"><div style={{ fontSize: '28px', marginBottom: '12px', opacity: 0.2 }}>⌕</div>Aucun résultat</div>
            )}

            {!query && !loading && (
              <div className="empty-state" style={{ marginTop: libStats.albums > 0 ? '24px' : '48px' }}>
                <div style={{ fontSize: '28px', marginBottom: '12px', opacity: 0.2 }}>♪</div>
                Recherchez un artiste, un album ou un titre
              </div>
            )}
          </div>
        )}

        {/* QUEUE */}
        {activeTab === 'queue' && (
          <div className="tab-enter">
            {activeJobs.length > 0 && (
              <div style={{ marginBottom: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <div className="section-label" style={{ color: 'var(--accent)', margin: 0 }}>En cours ({activeJobs.length})</div>
                  <span style={{ fontSize: '10px', color: 'var(--dim)' }}>Progression globale : {globalProgress}%</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {activeJobs.map(job => <QueueCard key={job.id} job={job} onCancel={cancelJob} onRetry={retryJob} />)}
                </div>
              </div>
            )}
            {Object.keys(groupedFinished).length > 0 && (
              <div>
                <div className="section-label">Historique ({finishedJobs.length})</div>
                {Object.entries(groupedFinished).map(([artist, ajobs]) => (
                  <div key={artist} style={{ marginBottom: '16px' }}>
                    <div style={{ fontSize: '10px', color: 'var(--dim)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ color: 'var(--text)', fontWeight: 500 }}>{artist}</span>
                      <span style={{ opacity: 0.5 }}>({ajobs.length})</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', paddingLeft: '8px', borderLeft: '1px solid var(--border)' }}>
                      {ajobs.map(job => <QueueCard key={job.id} job={job} onCancel={cancelJob} onRetry={retryJob} />)}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {jobs.length === 0 && (
              <div className="empty-state" style={{ paddingTop: '80px' }}>
                <div style={{ fontSize: '36px', marginBottom: '14px', opacity: 0.15 }}>↓</div>
                La file est vide.<br /><span style={{ opacity: 0.5 }}>Recherchez et téléchargez de la musique.</span>
              </div>
            )}
          </div>
        )}
      </main>

      <style>{`
        @keyframes toast-in { from { opacity:0; transform:translateX(16px); } to { opacity:1; transform:translateX(0); } }
        @keyframes fade-in  { from { opacity:0; } to { opacity:1; } }
        @keyframes panel-in { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
        @keyframes pulse { 0%,100%{opacity:0.3} 50%{opacity:0.6} }
        .dl-btn.in-lib { border-color:rgba(0,201,167,0.4); color:#00c9a7; }
        .dl-btn.in-lib:hover:not(:disabled) { background:rgba(0,201,167,0.15); border-color:#00c9a7; color:#00c9a7; }
      `}</style>
    </div>
  );
}
