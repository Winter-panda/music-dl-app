#!/usr/bin/env python3
"""Patch library/page.tsx to show tracklist when clicking an album."""

FILE = '/home/lesoudeer/music-dl-app/app/library/page.tsx'

with open(FILE, 'r') as f:
    content = f.read()

# 1. Ajouter expandedAlbum state
content = content.replace(
    "  const [expanded, setExpanded] = useState<string | null>(null);",
    "  const [expanded, setExpanded]       = useState<string | null>(null);\n  const [expandedAlbum, setExpandedAlbum] = useState<{artist:string;album:LibAlbum}|null>(null);"
)

# 2. Remplacer AlbumCard pour le rendre cliquable
old_album_card = """function AlbumCard({ album }: { album: LibAlbum }) {
  return (
    <div style={{
      background: 'var(--s1)', border: '1px solid var(--border)',
      borderRadius: '6px', overflow: 'hidden', transition: 'border-color 0.15s, transform 0.15s',
    }}
      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--accent)'; (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)'; }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'; (e.currentTarget as HTMLElement).style.transform = 'none'; }}
    >
      <div style={{ width: '100%', aspectRatio: '1', background: 'linear-gradient(135deg,#1a1a2e,#2a2a40)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {album.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/cover?path=${encodeURIComponent(album.cover)}`} alt={album.name}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
        ) : (
          <span style={{ fontSize: '32px', opacity: 0.3 }}>💿</span>
        )}
      </div>
      <div style={{ padding: '8px 10px' }}>
        <div style={{ fontSize: '11px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{album.name}</div>
        <div style={{ fontSize: '9px', color: 'var(--dim)', marginTop: '2px' }}>{album.tracks} titre{album.tracks > 1 ? 's' : ''}</div>
      </div>
    </div>
  );
}"""

new_album_card = """function AlbumCard({ album, artistName, onOpen }: { album: LibAlbum; artistName?: string; onOpen?: (artist:string, album:LibAlbum) => void }) {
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
        {album.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/cover?path=${encodeURIComponent(album.cover)}`} alt={album.name}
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
}"""

content = content.replace(old_album_card, new_album_card)

# 3. Ajouter le modal/vue album expanded + breadcrumb dans LibraryContent
# Ajouter après la déclaration de viewMode
content = content.replace(
    "  useEffect(() => { setViewMode(initView); }, [initView]);",
    """  useEffect(() => { setViewMode(initView); }, [initView]);

  const openAlbum = (artist: string, album: LibAlbum) => {
    setExpandedAlbum({ artist, album });
  };
  const closeAlbum = () => setExpandedAlbum(null);"""
)

# 4. Ajouter la vue album expanded avant le loading
content = content.replace(
    "        {loading && (",
    """        {/* ── VUE ALBUM (pistes) ── */}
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
                {expandedAlbum.album.cover
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={`/api/cover?path=${encodeURIComponent(expandedAlbum.album.cover)}`} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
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

        {!expandedAlbum && loading && ("""
)

content = content.replace(
    "        {!expandedAlbum && loading && (",
    "        {!expandedAlbum && loading && ("
)

# 5. Cacher les autres vues quand expandedAlbum est actif
content = content.replace(
    "        {/* ── VUE ARTISTES ── */}\n        {!loading && viewMode === 'artists' && (",
    "        {/* ── VUE ARTISTES ── */}\n        {!expandedAlbum && !loading && viewMode === 'artists' && ("
)
content = content.replace(
    "        {/* ── VUE ALBUMS ── */}\n        {!loading && viewMode === 'albums' && (",
    "        {/* ── VUE ALBUMS ── */}\n        {!expandedAlbum && !loading && viewMode === 'albums' && ("
)
content = content.replace(
    "        {/* ── VUE TITRES ── */}\n        {!loading && viewMode === 'tracks' && (",
    "        {/* ── VUE TITRES ── */}\n        {!expandedAlbum && !loading && viewMode === 'tracks' && ("
)

# 6. Mettre à jour les AlbumCard dans la vue artistes pour passer onOpen
content = content.replace(
    "                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '12px' }}>\n                      {artist.albums.map(album => <AlbumCard key={album.name} album={album} />)}",
    "                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '12px' }}>\n                      {artist.albums.map(album => <AlbumCard key={album.name} album={album} artistName={artist.name} onOpen={openAlbum} />)}"
)

# 7. Mettre à jour les AlbumCard dans la vue albums
content = content.replace(
    "            {filtered.flatMap(artist => artist.albums.map(album => ({ ...album, artistName: artist.name }))).map((album, i) => (\n              <div key={i}>\n                <AlbumCard album={album} />",
    "            {filtered.flatMap(artist => artist.albums.map(album => ({ ...album, artistName: artist.name }))).map((album, i) => (\n              <div key={i}>\n                <AlbumCard album={album} artistName={album.artistName} onOpen={openAlbum} />"
)

# 8. Ajouter l'animation fadeIn
content = content.replace(
    "        @keyframes pulse { 0%,100%{opacity:0.3} 50%{opacity:0.6} }",
    "        @keyframes pulse { 0%,100%{opacity:0.3} 50%{opacity:0.6} }\n        @keyframes fadeIn { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }"
)

with open(FILE, 'w') as f:
    f.write(content)

print('OK')
