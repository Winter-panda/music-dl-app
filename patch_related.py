#!/usr/bin/env python3
"""Patch search.py to add --related support."""

FILE = '/home/lesoudeer/music-dl-app/scripts/search.py'

with open(FILE, 'r') as f:
    content = f.read()

# Ajouter la fonction get_related
related_fn = """
def get_related(browse_id: str):
    yt = YTMusic()
    try:
        artist = yt.get_artist(browse_id)
        related = artist.get('related', {}).get('results', [])
        output = []
        for r in related:
            output.append({
                'title': r.get('title', ''),
                'browseId': r.get('browseId', ''),
                'subscribers': r.get('subscribers', ''),
                'thumbnail': r.get('thumbnails', [{}])[-1].get('url', '') if r.get('thumbnails') else '',
            })
        print(json.dumps(output, ensure_ascii=False))
    except Exception as e:
        print(json.dumps([]))

"""

content = content.replace(
    "def get_suggestions(query: str):",
    related_fn + "def get_suggestions(query: str):"
)

# Ajouter l'argument --related
content = content.replace(
    "    parser.add_argument('--suggestions',   metavar='QUERY')",
    "    parser.add_argument('--suggestions',   metavar='QUERY')\n    parser.add_argument('--related',       metavar='BROWSE_ID')"
)

# Ajouter le dispatch
content = content.replace(
    "    if args.album_tracks:",
    "    if args.related:\n        get_related(args.related)\n    elif args.album_tracks:"
)

with open(FILE, 'w') as f:
    f.write(content)

print('OK')
