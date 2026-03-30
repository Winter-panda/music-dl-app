#!/usr/bin/env python3
"""
Patch page.tsx to add playlist support.
Run: python3 patch_playlist.py
"""
import re

FILE = '/home/lesoudeer/music-dl-app/app/page.tsx'

with open(FILE, 'r') as f:
    content = f.read()

# 1. Ajouter l'interface PlaylistData après les autres interfaces
playlist_interface = """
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
"""

# Insérer après "interface LibStats"
content = content.replace(
    'interface LibStats { artists: number; albums: number; tracks: number; }',
    'interface LibStats { artists: number; albums: number; tracks: number; }' + playlist_interface,
    1
)

# 2. Ajouter l'état playlist après les autres états
playlist_state = "\n  const [playlist, setPlaylist]           = useState<PlaylistData | null>(null);"
content = content.replace(
    "  const [preview, setPreview]             = useState<PreviewItem | null>(null);",
    "  const [preview, setPreview]             = useState<PreviewItem | null>(null);" + playlist_state,
    1
)

# 3. Patcher doSearch pour détecter les playlists et réinitialiser le state
content = content.replace(
    "    setShowHistory(false); setLoading(true); setError(''); setResults([]);\n    setEnriched(null); setExpandedAlbum(null); setArtistView(null);",
    "    setShowHistory(false); setLoading(true); setError(''); setResults([]);\n    setEnriched(null); setExpandedAlbum(null); setArtistView(null); setPlaylist(null);",
    1
)

content = content.replace(
    "      setResults(data.results || []);\n      setEnriched(data.enriched || null);",
    """      if (data.isPlaylist && data.playlist) {
        setPlaylist(data.playlist);
      } else {
        setResults(data.results || []);
        setEnriched(data.enriched || null);
      }""",
    1
)

# 4. Ajouter la vue playlist dans le JSX (après le bloc enriched && !artistView)
playlist_view = """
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
"""

# Insérer après le bloc error
content = content.replace(
    "            {error && <div className=\"error-bar\">⚠ {error}</div>}",
    "            {error && <div className=\"error-bar\">⚠ {error}</div>}" + playlist_view,
    1
)

with open(FILE, 'w') as f:
    f.write(content)

print('OK')
