'use client';

import { useState, useEffect, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';

interface LibTrack {
  title: string;
  track: number;
  artist: string;
  album: string;
  filename: string;
}

interface LibAlbum {
  name: string;
  tracks: number;
  cover: string | null;
  albumPath: string;
  trackList?: LibTrack[];
}

interface LibArtist {
  name: string;
  albums: LibAlbum[];
  totalTracks: number;
}

interface Stats { artists: number; albums: number; tracks: number; }

type ViewMode = 'artists' | 'albums' | 'tracks';


function coverUrl(album: LibAlbum): string {
  // Priorité : fichier image existant → sinon extraction depuis dossier (FLAC metadata)
  if (album.cover) return `/api/cover?path=${encodeURIComponent(album.cover)}`;
  if (album.albumPath) return `/api/cover?path=${encodeURIComponent(album.albumPath)}`;
  return '';
}

function AlbumCard({ album, artistName, onOpen }: { album: LibAlbum; artistName?: string; onOpen?: (artist:string, album:LibAlbum) => void }) {
  return (
    <div
      onClick={() => onOpen && artistName && onOpen(artistName, album)}
      style={{
        background: 'var(--s1)', border: '1px solid var(--border)',
        borderRadius: '6px', overflow: 'hidden', transition: 'border-color 0.15s, transform 0.15s',
        cursor: onOpen ? 'pointer' : 'default',
      }}
      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--accent)'; (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)'; }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'; (e.currentTarget as HTMLElement).style.transform = 'none'; }}
    >
      <div style={{ width: '100%', aspectRatio: '1', background: 'linear-gradient(135deg,#1a1a2e,#2a2a40)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', position: 'relative' }}>
        {(album.cover || album.albumPath) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={coverUrl(album)} alt={album.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
        ) : (
          <span style={{ fontSize: '32px', opacity: 0.3 }}>💿</span>
        )}
        {onOpen && (
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0)', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background 0.15s' }}
            onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'rgba(0,0,0,0.45)'}
            onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'rgba(0,0,0,0)'}
          >
            <span style={{ fontSize: '20px', opacity: 0, transition: 'opacity 0.15s' }}
              onMouseEnter={e => (e.currentTarget as HTMLElement).style.opacity = '1'}
              onMouseLeave={e => (e.currentTarget as HTMLElement).style.opacity = '0'}
            >▶</span>
          </div>
        )}
      </div>
      <div style={{ padding: '8px 10px' }}>
        <div style={{ fontSize: '11px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{album.name}</div>
        <div style={{ fontSize: '9px', color: 'var(--dim)', marginTop: '2px' }}>{album.tracks} titre{album.tracks > 1 ? 's' : ''}</div>
      </div>
    </div>
  );
}

function LibraryContent() {
  const params   = useSearchParams();
  const initView = (params.get('view') as ViewMode) || 'artists';

  const [library, setLibrary]   = useState<LibArtist[]>([]);
  const [stats, setStats]       = useState<Stats>({ artists: 0, albums: 0, tracks: 0 });
  const [loading, setLoading]   = useState(true);
  const [search, setSearch]     = useState('');
  const [expanded, setExpanded]       = useState<string | null>(null);
  const [expandedAlbum, setExpandedAlbum] = useState<{artist:string;album:LibAlbum}|null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(initView);

  useEffect(() => { setViewMode(initView); }, [initView]);

  const openAlbum = (artist: string, album: LibAlbum) => {
    setExpandedAlbum({ artist, album });
  };
  const closeAlbum = () => setExpandedAlbum(null);

  useEffect(() => {
    fetch('/api/library').then(r => r.json()).then(d => {
      setLibrary(d.library || []);
      setStats(d.stats || { artists: 0, albums: 0, tracks: 0 });
    }).finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    if (!search.trim()) return library;
    const q = search.toLowerCase();
    return library
      .map(artist => ({
        ...artist,
        albums: artist.albums.map(album => ({
          ...album,
          trackList: album.trackList?.filter(t => t.title.toLowerCase().includes(q)),
        })).filter(a => a.name.toLowerCase().includes(q) || (a.trackList && a.trackList.length > 0)),
      }))
      .filter(artist => artist.name.toLowerCase().includes(q) || artist.albums.length > 0);
  }, [library, search]);

  // Tous les titres à plat
  const allTracks = useMemo(() => {
    const q = search.toLowerCase();
    return library.flatMap(artist =>
      artist.albums.flatMap(album =>
        (album.trackList || [])
          .filter(t => !q || t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q) || t.album.toLowerCase().includes(q))
          .map(t => ({ ...t, cover: album.cover }))
      )
    );
  }, [library, search]);

  const tabs: { key: ViewMode; label: string; count: number }[] = [
    { key: 'artists', label: 'Artistes', count: stats.artists },
    { key: 'albums',  label: 'Albums',   count: stats.albums },
    { key: 'tracks',  label: 'Titres',   count: stats.tracks },
  ];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', fontFamily: 'var(--font-mono)' }}>

      {/* Header */}
      <header style={{
        background: 'rgba(8,8,16,0.94)', borderBottom: '1px solid var(--border)',
        padding: '12px 24px', display: 'flex', alignItems: 'center',
        justifyContent: 'space-between', position: 'sticky', top: 0, zIndex: 100,
        backdropFilter: 'blur(14px)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <a href="/" style={{ color: 'var(--dim)', fontSize: '10px', letterSpacing: '0.08em', textDecoration: 'none', border: '1px solid var(--border)', borderRadius: '4px', padding: '4px 10px', transition: 'all 0.15s' }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--accent)'; (e.currentTarget as HTMLElement).style.color = 'var(--accent)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'; (e.currentTarget as HTMLElement).style.color = 'var(--dim)'; }}
          >🏠 Accueil</a>
          <div>
            <div style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontSize: '18px', color: 'var(--accent)' }}>Bibliothèque</div>
            <div style={{ fontSize: '9px', color: 'var(--dim)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
              {stats.artists} artistes · {stats.albums} albums · {stats.tracks.toLocaleString()} titres
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '6px' }}>
          {tabs.map(t => (
            <button key={t.key} onClick={() => setViewMode(t.key)} style={{
              background: viewMode === t.key ? 'var(--accent-dim)' : 'transparent',
              border: `1px solid ${viewMode === t.key ? 'var(--accent)' : 'var(--border)'}`,
              borderRadius: '4px', color: viewMode === t.key ? 'var(--accent)' : 'var(--dim)',
              padding: '4px 12px', fontSize: '10px', cursor: 'pointer',
              letterSpacing: '0.08em', textTransform: 'uppercase', transition: 'all 0.15s',
            }}>
              {t.label}
              <span style={{ marginLeft: '6px', opacity: 0.6, fontSize: '9px' }}>({t.count.toLocaleString()})</span>
            </button>
          ))}
        </div>
      </header>

      <main style={{ maxWidth: '1100px', margin: '0 auto', padding: '24px 16px' }}>

        {/* Search */}
        <div style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--s1)', border: '1px solid var(--border2)', borderRadius: '6px', padding: '8px 12px' }}>
          <span style={{ color: 'var(--dim)', fontSize: '16px' }}>⌕</span>
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder={`Rechercher dans les ${tabs.find(t => t.key === viewMode)?.label.toLowerCase()}...`}
            style={{ flex: 1, background: 'none', border: 'none', outline: 'none', color: 'var(--text)', fontFamily: 'var(--font-mono)', fontSize: '13px' }} />
          {search && <button onClick={() => setSearch('')} style={{ background: 'none', border: 'none', color: 'var(--dim)', cursor: 'pointer', fontSize: '14px' }}>✕</button>}
        </div>

        {/* ── VUE ALBUM (pistes) ── */}
        {expandedAlbum && (
          <div style={{ animation: 'fadeIn 0.2s ease' }}>
            {/* Breadcrumb */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px', fontSize: '11px', color: 'var(--dim)' }}>
              <button onClick={closeAlbum} style={{ background: 'transparent', border: '1px solid var(--border)', borderRadius: '4px', color: 'var(--dim)', padding: '3px 8px', fontSize: '10px', cursor: 'pointer', transition: 'all 0.15s' }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--accent)'; (e.currentTarget as HTMLElement).style.color = 'var(--accent)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'; (e.currentTarget as HTMLElement).style.color = 'var(--dim)'; }}
              >← Retour</button>
              <span style={{ opacity: 0.4 }}>›</span>
              <span>{expandedAlbum.artist}</span>
              <span style={{ opacity: 0.4 }}>›</span>
              <span style={{ color: 'var(--text)' }}>{expandedAlbum.album.name}</span>
            </div>
            {/* Header album */}
            <div style={{ display: 'flex', gap: '16px', alignItems: 'center', marginBottom: '20px', background: 'var(--s1)', border: '1px solid var(--border)', borderRadius: '8px', padding: '16px' }}>
              <div style={{ width: 80, height: 80, borderRadius: '6px', background: 'linear-gradient(135deg,#1a1a2e,#2a2a40)', flexShrink: 0, overflow: 'hidden' }}>
                {(expandedAlbum.album.cover || expandedAlbum.album.albumPath)
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={coverUrl(expandedAlbum.album)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                  : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '28px', opacity: 0.3 }}>💿</div>
                }
              </div>
              <div>
                <div style={{ fontSize: '18px', fontWeight: 700, marginBottom: '4px' }}>{expandedAlbum.album.name}</div>
                <div style={{ fontSize: '12px', color: 'var(--dim)' }}>{expandedAlbum.artist}</div>
                <div style={{ fontSize: '11px', color: 'var(--dim)', marginTop: '4px' }}>{expandedAlbum.album.tracks} titre{expandedAlbum.album.tracks > 1 ? 's' : ''}</div>
              </div>
            </div>
            {/* Liste des pistes */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              {(expandedAlbum.album.trackList || []).length === 0 && (
                <div style={{ textAlign: 'center', color: 'var(--dim)', padding: '32px', fontSize: '12px' }}>Aucune piste trouvée</div>
              )}
              {(expandedAlbum.album.trackList || []).map((t, i) => (
                <div key={i} style={{
                  display: 'flex', alignItems: 'center', gap: '12px',
                  padding: '8px 12px', background: 'var(--s1)',
                  border: '1px solid var(--border)', borderRadius: '5px',
                  transition: 'border-color 0.15s',
                }}
                  onMouseEnter={e => (e.currentTarget as HTMLElement).style.borderColor = 'var(--border2)'}
                  onMouseLeave={e => (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'}
                >
                  <span style={{ fontSize: '10px', color: 'var(--dim)', width: '24px', textAlign: 'right', flexShrink: 0 }}>{t.track || i+1}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '12px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</div>
                    <div style={{ fontSize: '10px', color: 'var(--dim)', marginTop: '1px' }}>{t.artist || expandedAlbum.artist}</div>
                  </div>
                  <span style={{ fontSize: '10px', color: 'var(--dim)', flexShrink: 0 }}>{t.filename.replace(/\.[^.]+$/, '').match(/(\d+:\d+)$/)?.[1] || ''}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {!expandedAlbum && loading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {[...Array(8)].map((_, i) => <div key={i} style={{ height: '52px', background: 'var(--s1)', borderRadius: '6px', opacity: 1 - i * 0.1, animation: 'pulse 1.4s ease-in-out infinite' }} />)}
          </div>
        )}

        {/* ── VUE ARTISTES ── */}
        {!expandedAlbum && !loading && viewMode === 'artists' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            {filtered.length === 0 && <div style={{ textAlign: 'center', color: 'var(--dim)', padding: '48px 0', fontSize: '12px' }}>Aucun résultat</div>}
            {filtered.map(artist => (
              <div key={artist.name}>
                <div onClick={() => setExpanded(expanded === artist.name ? null : artist.name)} style={{
                  display: 'flex', alignItems: 'center', gap: '12px',
                  padding: '10px 14px', background: 'var(--s1)',
                  border: `1px solid ${expanded === artist.name ? 'var(--accent)' : 'var(--border)'}`,
                  borderRadius: expanded === artist.name ? '6px 6px 0 0' : '6px',
                  cursor: 'pointer', transition: 'border-color 0.15s',
                  borderBottom: expanded === artist.name ? 'none' : undefined,
                }}
                  onMouseEnter={e => { if (expanded !== artist.name) (e.currentTarget as HTMLElement).style.borderColor = 'var(--border2)'; }}
                  onMouseLeave={e => { if (expanded !== artist.name) (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'; }}
                >
                  <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(135deg,#1a1a2e,#2a2a40)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', flexShrink: 0 }}>👤</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '13px', fontWeight: 500 }}>{artist.name}</div>
                    <div style={{ fontSize: '10px', color: 'var(--dim)', marginTop: '1px' }}>
                      {artist.albums.length} album{artist.albums.length > 1 ? 's' : ''} · {artist.totalTracks} titre{artist.totalTracks > 1 ? 's' : ''}
                    </div>
                  </div>
                  <span style={{ color: 'var(--dim)', fontSize: '12px' }}>{expanded === artist.name ? '▾' : '▸'}</span>
                </div>

                {expanded === artist.name && (
                  <div style={{ background: 'var(--s2)', border: '1px solid var(--accent)', borderTop: 'none', borderRadius: '0 0 6px 6px', padding: '16px', marginBottom: '4px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '12px' }}>
                      {artist.albums.map(album => <AlbumCard key={album.name} album={album} artistName={artist.name} onOpen={openAlbum} />)}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* ── VUE ALBUMS ── */}
        {!expandedAlbum && !loading && viewMode === 'albums' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '12px' }}>
            {filtered.flatMap(artist => artist.albums.map(album => ({ ...album, artistName: artist.name }))).map((album, i) => (
              <div key={i}>
                <AlbumCard album={album} artistName={album.artistName} onOpen={openAlbum} />
                <div style={{ fontSize: '10px', color: 'var(--dim)', marginTop: '4px', paddingLeft: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{album.artistName}</div>
              </div>
            ))}
            {filtered.flatMap(a => a.albums).length === 0 && (
              <div style={{ gridColumn: '1/-1', textAlign: 'center', color: 'var(--dim)', padding: '48px 0', fontSize: '12px' }}>Aucun résultat</div>
            )}
          </div>
        )}

        {/* ── VUE TITRES ── */}
        {!expandedAlbum && !loading && viewMode === 'tracks' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            {allTracks.length === 0 && <div style={{ textAlign: 'center', color: 'var(--dim)', padding: '48px 0', fontSize: '12px' }}>Aucun résultat</div>}
            {allTracks.map((t, i) => (
              <div key={i} style={{
                display: 'flex', alignItems: 'center', gap: '12px',
                padding: '8px 12px', background: 'var(--s1)',
                border: '1px solid var(--border)', borderRadius: '5px',
                transition: 'border-color 0.15s',
              }}
                onMouseEnter={e => (e.currentTarget as HTMLElement).style.borderColor = 'var(--border2)'}
                onMouseLeave={e => (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'}
              >
                {/* Cover mini */}
                <div style={{ width: 36, height: 36, borderRadius: '4px', background: 'linear-gradient(135deg,#1a1a2e,#2a2a40)', flexShrink: 0, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {t.cover
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={`/api/cover?path=${encodeURIComponent(t.cover)}`} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                    : <span style={{ fontSize: '14px', opacity: 0.3 }}>♪</span>
                  }
                </div>
                {/* Numéro */}
                <span style={{ fontSize: '10px', color: 'var(--dim)', width: '20px', textAlign: 'right', flexShrink: 0 }}>{t.track || '—'}</span>
                {/* Titre */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '12px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</div>
                  <div style={{ fontSize: '10px', color: 'var(--dim)', marginTop: '1px' }}>
                    {t.artist} · <span style={{ color: 'var(--dim)' }}>{t.album}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <style>{`
        @keyframes pulse { 0%,100%{opacity:0.3} 50%{opacity:0.6} }
        @keyframes fadeIn { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
      `}</style>
    </div>
  );
}

export default function LibraryPage() {
  return <Suspense><LibraryContent /></Suspense>;
}
