#!/usr/bin/env python3
"""Patch page.tsx to add autocomplete with local library + YouTube Music suggestions."""

FILE = '/home/lesoudeer/music-dl-app/app/page.tsx'

with open(FILE, 'r') as f:
    content = f.read()

# 1. Ajouter les états autocomplete après showHistory
new_states = """
  // Autocomplete
  const [suggestions, setSuggestions]       = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [sugLoading, setSugLoading]         = useState(false);
  const sugTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
"""

content = content.replace(
    "  const inputRef   = useRef<HTMLInputElement>(null);",
    new_states + "\n  const inputRef   = useRef<HTMLInputElement>(null);"
)

# 2. Ajouter la fonction fetchSuggestions après selectHistory
fetch_fn = """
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

"""

content = content.replace(
    "  const selectHistory = (h: string) => {",
    fetch_fn + "  const selectHistory = (h: string) => {"
)

# 3. Ajouter libArtists et libAlbumNames aux états library
content = content.replace(
    "  const [libAlbums, setLibAlbums] = useState<string[]>([]);",
    """  const [libAlbums, setLibAlbums]       = useState<string[]>([]);
  const [libArtists, setLibArtists]     = useState<string[]>([]);
  const [libAlbumNames, setLibAlbumNames] = useState<string[]>([]);"""
)

# 4. Mettre à jour le useEffect library pour stocker artistes et albums
content = content.replace(
    """    fetch('/api/library').then(r => r.json()).then(d => {
      if (d.albumsNorm) setLibAlbums(d.albumsNorm);
      if (d.stats)      setLibStats(d.stats);
    }).catch(() => {});""",
    """    fetch('/api/library').then(r => r.json()).then(d => {
      if (d.albumsNorm)  setLibAlbums(d.albumsNorm);
      if (d.artistsNorm) setLibArtists(d.artistsNorm);
      if (d.albums)      setLibAlbumNames(d.albums);
      if (d.stats)       setLibStats(d.stats);
    }).catch(() => {});"""
)

# 5. Patcher le onChange de l'input pour déclencher fetchSuggestions
content = content.replace(
    "                  onChange={e => { setQuery(e.target.value); setShowHistory(true); }}",
    """                  onChange={e => {
                    const val = e.target.value;
                    setQuery(val);
                    setShowHistory(true);
                    if (!val.trim()) { setSuggestions([]); setShowSuggestions(false); }
                    else fetchSuggestions(val);
                  }}"""
)

# 6. Patcher onFocus pour afficher suggestions si déjà du texte
content = content.replace(
    "                  onFocus={() => { setInputFocused(true); setShowHistory(true); }}",
    "                  onFocus={() => { setInputFocused(true); setShowHistory(true); if (query.trim().length >= 2) fetchSuggestions(query); }}"
)

# 7. Patcher le bouton ✕ pour effacer suggestions
content = content.replace(
    "                    style={{ background: 'none', border: 'none', color: 'var(--dim)', fontSize: '14px', cursor: 'pointer', padding: '0 4px' }}>✕</button>",
    "                    style={{ background: 'none', border: 'none', color: 'var(--dim)', fontSize: '14px', cursor: 'pointer', padding: '0 4px' }} onClick={() => { setQuery(''); setResults([]); setEnriched(null); setSuggestions([]); setShowSuggestions(false); inputRef.current?.focus(); }}>✕</button>"
)

# 8. Ajouter le dropdown suggestions juste après le dropdown historique
suggestions_dropdown = """
              {/* Dropdown autocomplete */}
              {showSuggestions && !showHistoryDropdown && suggestions.length > 0 && (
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
                        {isLocal && <span style={{ fontSize: '9px', color: 'var(--accent2)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>bibliothèque</span>}
                      </div>
                    );
                  })}
                </div>
              )}
"""

content = content.replace(
    "            </div>\n\n            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>",
    suggestions_dropdown + "\n            </div>\n\n            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>"
)

# 9. Fermer showSuggestions quand on clique en dehors
content = content.replace(
    "    document.addEventListener('mousedown', h);",
    """    document.addEventListener('mousedown', h);
    // Ferme aussi les suggestions
    const closeSug = (e: MouseEvent) => {
      if (inputRef.current && !inputRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', closeSug);"""
)
content = content.replace(
    "    return () => document.removeEventListener('mousedown', h);",
    "    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('mousedown', closeSug); };"
)

with open(FILE, 'w') as f:
    f.write(content)

print('OK')
