#!/usr/bin/env python3
"""
Récupère les genres YouTube Music pour tous les artistes de la bibliothèque.
Stocke le résultat dans .genres.json.
Lance en arrière-plan : python3 scripts/fetch_genres.py &
"""
import os
import json
import time
import sys

MUSIC_PATH   = os.environ.get('JELLYFIN_MUSIC_PATH', '/var/mnt/stockage/Musique')
GENRES_FILE  = os.path.join(os.path.dirname(__file__), '..', '.genres.json')
GENRES_FILE  = os.path.abspath(GENRES_FILE)

def load_existing():
    try:
        if os.path.exists(GENRES_FILE):
            return json.load(open(GENRES_FILE))
    except:
        pass
    return {}

def save(data):
    with open(GENRES_FILE, 'w') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

def get_artists():
    try:
        return [d for d in os.listdir(MUSIC_PATH)
                if os.path.isdir(os.path.join(MUSIC_PATH, d)) and not d.startswith('.')]
    except:
        return []

def fetch_genre(artist_name: str) -> list:
    try:
        from ytmusicapi import YTMusic
        yt = YTMusic()
        results = yt.search(artist_name, filter='artists', limit=1)
        if not results:
            return []
        browse_id = results[0].get('browseId')
        if not browse_id:
            return []
        info = yt.get_artist(browse_id)
        # Cherche dans description ou genre
        desc = info.get('description', '') or ''
        genre_keywords = {
            'metal': 'Metal', 'rock': 'Rock', 'punk': 'Punk',
            'pop': 'Pop', 'hip hop': 'Hip-Hop', 'rap': 'Hip-Hop',
            'jazz': 'Jazz', 'blues': 'Blues', 'classical': 'Classique',
            'electronic': 'Électronique', 'edm': 'Électronique', 'techno': 'Électronique',
            'reggae': 'Reggae', 'folk': 'Folk', 'country': 'Country',
            'r&b': 'R&B', 'soul': 'Soul', 'funk': 'Funk',
            'alternative': 'Alternative', 'indie': 'Indie',
            'hardcore': 'Hardcore', 'grunge': 'Grunge',
            'black metal': 'Black Metal', 'death metal': 'Death Metal',
            'heavy metal': 'Heavy Metal', 'thrash': 'Thrash Metal',
        }
        desc_lower = desc.lower()
        found = []
        for kw, genre in genre_keywords.items():
            if kw in desc_lower and genre not in found:
                found.append(genre)
        return found[:2] or ['Autre']
    except Exception as e:
        return []

def main():
    artists  = get_artists()
    existing = load_existing()
    total    = len(artists)
    done     = 0

    print(f'[genres] {total} artistes à traiter', flush=True)

    for artist in artists:
        if artist in existing:
            done += 1
            continue

        genres = fetch_genre(artist)
        existing[artist] = genres
        save(existing)
        done += 1

        print(f'[genres] {done}/{total} {artist} → {genres}', flush=True)
        time.sleep(1.5)  # Évite le rate limit

    print(f'[genres] Terminé — {total} artistes traités', flush=True)

if __name__ == '__main__':
    main()
