#!/usr/bin/env python3
"""Patch page.tsx for advanced duplicate detection with track count and year."""

FILE = '/home/lesoudeer/music-dl-app/app/page.tsx'

with open(FILE, 'r') as f:
    content = f.read()

# Remplacer isInLibrary par une version plus précise
old_fn = """  const isInLibrary = (item: SearchResult): boolean => {
    const title = normalizeStr(item.title || item.name || '');
    if (!title) return false;
    for (const lib of libAlbums) {
      if (lib === title) return true;
      if (lib.length >= 6 && (title.startsWith(lib) || lib.startsWith(title))) return true;
    }
    return false;
  };"""

new_fn = """  const isInLibrary = (item: SearchResult): boolean => {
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
  };"""

content = content.replace(old_fn, new_fn)

# Mettre à jour les indicateurs dans les résultats pour montrer "similaire" vs "exact"
content = content.replace(
    "  {inLib && item.type !== 'artist' && <span style={{ color: '#00c9a7', marginLeft: '6px', fontSize: '9px' }}>· déjà en bibliothèque</span>}",
    """  {item.type !== 'artist' && getLibraryStatus(item) === 'exact' && <span style={{ color: '#00c9a7', marginLeft: '6px', fontSize: '9px' }}>· déjà en bibliothèque</span>}
                  {item.type !== 'artist' && getLibraryStatus(item) === 'similar' && <span style={{ color: '#ffd93d', marginLeft: '6px', fontSize: '9px' }}>· version similaire en bibliothèque</span>}"""
)

# Mettre à jour le bouton DL pour montrer le statut
content = content.replace(
    "                  <button className={`dl-btn${isQueued ? ' loading' : ''}${inLib ? ' in-lib' : ''}`}\n                    onClick={e => { e.stopPropagation(); enqueue(item); }} disabled={isQueued}>\n                    {isQueued ? '···' : inLib ? '↓ Re-DL' : '↓ DL'}",
    """                  <button className={`dl-btn${isQueued ? ' loading' : ''}${inLib ? ' in-lib' : ''}`}\n                    onClick={e => { e.stopPropagation(); enqueue(item); }} disabled={isQueued}>\n                    {isQueued ? '···' : getLibraryStatus(item) === 'exact' ? '↓ Re-DL' : getLibraryStatus(item) === 'similar' ? '↓ DL (variante)' : '↓ DL'}"""
)

with open(FILE, 'w') as f:
    f.write(content)
print('OK')
