#!/usr/bin/env python3
"""Patch library/page.tsx to use albumPath for FLAC cover extraction."""

FILE = '/home/lesoudeer/music-dl-app/app/library/page.tsx'

with open(FILE, 'r') as f:
    content = f.read()

# 1. Ajouter albumPath dans l'interface LibAlbum
content = content.replace(
    """interface LibAlbum {
  name: string;
  tracks: number;
  cover: string | null;
  trackList?: LibTrack[];
}""",
    """interface LibAlbum {
  name: string;
  tracks: number;
  cover: string | null;
  albumPath: string;
  trackList?: LibTrack[];
}"""
)

# 2. Fonction helper pour l'URL de la cover
# Insère après les imports
cover_fn = """
function coverUrl(album: LibAlbum): string {
  // Priorité : fichier image existant → sinon extraction depuis dossier (FLAC metadata)
  if (album.cover) return `/api/cover?path=${encodeURIComponent(album.cover)}`;
  if (album.albumPath) return `/api/cover?path=${encodeURIComponent(album.albumPath)}`;
  return '';
}

"""

content = content.replace(
    "function AlbumCard(",
    cover_fn + "function AlbumCard("
)

# 3. Remplacer toutes les occurrences de l'URL cover dans AlbumCard
content = content.replace(
    "`/api/cover?path=${encodeURIComponent(album.cover)}`",
    "coverUrl(album)"
)

# 4. Remplacer dans la vue album expanded (header)
content = content.replace(
    "`/api/cover?path=${encodeURIComponent(expandedAlbum.album.cover)}`",
    "coverUrl(expandedAlbum.album)"
)

# 5. Remplacer les conditions {album.cover ? ... } par la nouvelle logique
content = content.replace(
    "{album.cover ? (\n          // eslint-disable-next-line @next/next/no-img-element\n          <img src={`/api/cover?path=${encodeURIComponent(album.cover)}`} alt={album.name}",
    "{(album.cover || album.albumPath) ? (\n          // eslint-disable-next-line @next/next/no-img-element\n          <img src={coverUrl(album)} alt={album.name}"
)

# 6. Même chose dans expandedAlbum header
content = content.replace(
    "{expandedAlbum.album.cover\n                  // eslint-disable-next-line @next/next/no-img-element\n                  ? <img src={`/api/cover?path=${encodeURIComponent(expandedAlbum.album.cover)}`}",
    "{(expandedAlbum.album.cover || expandedAlbum.album.albumPath)\n                  // eslint-disable-next-line @next/next/no-img-element\n                  ? <img src={coverUrl(expandedAlbum.album)}"
)

with open(FILE, 'w') as f:
    f.write(content)

print('OK')
