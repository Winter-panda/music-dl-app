#!/usr/bin/env python3
"""Patch page.tsx to add personalized suggestions on empty homepage."""

FILE = '/home/lesoudeer/music-dl-app/app/page.tsx'

with open(FILE, 'r') as f:
    content = f.read()

# 1. Ajouter interface et état suggestions
new_interface = """
interface ArtistSuggestion {
  title: string;
  browseId: string;
  thumbnail: string;
  subscribers: string;
  basedOn: string;
}
"""

content = content.replace(
    "interface LibStats { artists: number; albums: number; tracks: number; }",
    "interface LibStats { artists: number; albums: number; tracks: number; }" + new_interface
)

# 2. Ajouter état
content = content.replace(
    "  const [libAlbums, setLibAlbums]       = useState<string[]>([]);",
    """  const [libAlbums, setLibAlbums]       = useState<string[]>([]);
  const [reco, setReco]                 = useState<ArtistSuggestion[]>([]);
  const [recoLoading, setRecoLoading]   = useState(false);
  const [recoBasedOn, setRecoBasedOn]   = useState<string[]>([]);"""
)

# 3. Charger les suggestions après la bibliothèque
content = content.replace(
    "    fetch('/api/library').then(r => r.json()).then(d => {",
    """    // Suggestions personnalisées
    setRecoLoading(true);
    fetch('/api/reco').then(r => r.json()).then(d => {
      setReco(d.suggestions || []);
      setRecoBasedOn(d.basedOn || []);
    }).catch(() => {}).finally(() => setRecoLoading(false));

    fetch('/api/library').then(r => r.json()).then(d => {"""
)

# 4. Ajouter la section suggestions dans le JSX (après les stats, avant la barre de recherche)
suggestions_section = """
            {/* Suggestions personnalisées */}
            {!query && (reco.length > 0 || recoLoading) && (
              <div style={{ marginBottom: '24px', animation: 'fade-in 0.4s ease' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text)', marginBottom: '2px' }}>Vous pourriez aimer</div>
                    {recoBasedOn.length > 0 && (
                      <div style={{ fontSize: '10px', color: 'var(--dim)' }}>
                        Basé sur : {recoBasedOn.slice(0, 3).join(', ')}
                      </div>
                    )}
                  </div>
                  <button onClick={() => {
                    setReco([]); setRecoLoading(true);
                    fetch('/api/reco?refresh=1').then(r => r.json()).then(d => {
                      setReco(d.suggestions || []); setRecoBasedOn(d.basedOn || []);
                    }).finally(() => setRecoLoading(false));
                  }} style={{ background: 'none', border: '1px solid var(--border)', borderRadius: '4px', color: 'var(--dim)', fontSize: '10px', padding: '3px 8px', cursor: 'pointer', transition: 'all 0.15s' }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--accent)'; (e.currentTarget as HTMLElement).style.color = 'var(--accent)'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'; (e.currentTarget as HTMLElement).style.color = 'var(--dim)'; }}
                  >↺ Rafraîchir</button>
                </div>

                {recoLoading && reco.length === 0 ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: '10px' }}>
                    {[...Array(6)].map((_, i) => (
                      <div key={i} style={{ background: 'var(--s1)', borderRadius: '8px', overflow: 'hidden', opacity: 1 - i * 0.1, animation: 'pulse 1.4s ease-in-out infinite' }}>
                        <div style={{ aspectRatio: '1', background: 'var(--s2)' }} />
                        <div style={{ padding: '8px', height: 40 }} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: '10px' }}>
                    {reco.map((artist, i) => (
                      <div key={artist.browseId || i}
                        onClick={() => {
                          setQuery(artist.title);
                          setSearchType('albums');
                          openArtist({ type: 'artist', name: artist.title, browseId: artist.browseId, thumbnail: artist.thumbnail });
                        }}
                        style={{ background: 'var(--s1)', border: '1px solid var(--border)', borderRadius: '8px', overflow: 'hidden', cursor: 'pointer', transition: 'border-color 0.15s, transform 0.15s' }}
                        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--accent)'; (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)'; }}
                        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'; (e.currentTarget as HTMLElement).style.transform = 'none'; }}
                      >
                        {/* Avatar artiste */}
                        <div style={{ aspectRatio: '1', background: 'linear-gradient(135deg,#1a1a2e,#2a2a40)', overflow: 'hidden', position: 'relative' }}>
                          {artist.thumbnail
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={artist.thumbnail} alt={artist.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '28px' }}>👤</div>
                          }
                        </div>
                        <div style={{ padding: '8px 10px' }}>
                          <div style={{ fontSize: '11px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{artist.title}</div>
                          {artist.subscribers && <div style={{ fontSize: '9px', color: 'var(--dim)', marginTop: '2px' }}>{artist.subscribers} abonn.</div>}
                          <div style={{ fontSize: '9px', color: 'var(--accent)', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            Car vous aimez {artist.basedOn}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

"""

content = content.replace(
    "            {/* Search bar */}\n            <div style={{ marginBottom: '8px', position: 'relative' }}>",
    suggestions_section + "            {/* Search bar */}\n            <div style={{ marginBottom: '8px', position: 'relative' }}>"
)

with open(FILE, 'w') as f:
    f.write(content)

print('OK')
