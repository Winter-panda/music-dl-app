#!/usr/bin/env python3
"""
YouTube Music search script using ytmusicapi.
"""
import sys
import json
import argparse
from ytmusicapi import YTMusic

def search(query: str, search_type: str = "songs", limit: int = 10):
    yt = YTMusic()
    results = yt.search(query, filter=search_type, limit=limit)
    output = []
    for item in results:
        try:
            if search_type == "songs":
                entry = {
                    "type": "track",
                    "videoId": item.get("videoId", ""),
                    "title": item.get("title", ""),
                    "artist": ", ".join([a["name"] for a in item.get("artists", [])]),
                    "album": item.get("album", {}).get("name", "") if item.get("album") else "",
                    "duration": item.get("duration", ""),
                    "thumbnail": item.get("thumbnails", [{}])[-1].get("url", "") if item.get("thumbnails") else "",
                    "year": item.get("year", ""),
                }
            elif search_type == "albums":
                entry = {
                    "type": "album",
                    "browseId": item.get("browseId", ""),
                    "title": item.get("title", ""),
                    "artist": ", ".join([a["name"] for a in item.get("artists", [])]),
                    "year": item.get("year", ""),
                    "trackCount": item.get("trackCount", 0),
                    "thumbnail": item.get("thumbnails", [{}])[-1].get("url", "") if item.get("thumbnails") else "",
                }
            elif search_type == "artists":
                entry = {
                    "type": "artist",
                    "browseId": item.get("browseId", ""),
                    "name": item.get("artist", item.get("title", "")),
                    "thumbnail": item.get("thumbnails", [{}])[-1].get("url", "") if item.get("thumbnails") else "",
                }
            else:
                continue
            output.append(entry)
        except Exception:
            continue
    print(json.dumps(output, ensure_ascii=False))

def get_album_tracks(browse_id: str):
    yt = YTMusic()
    try:
        album = yt.get_album(browse_id)
        tracks = []
        for track in album.get("tracks", []):
            tracks.append({
                "videoId": track.get("videoId", ""),
                "title": track.get("title", ""),
                "artist": ", ".join([a["name"] for a in track.get("artists", [])]),
                "duration": track.get("duration", ""),
                "trackNumber": track.get("trackNumber", 0),
            })
        result = {
            "title": album.get("title", ""),
            "artist": ", ".join([a["name"] for a in album.get("artists", [])]),
            "year": album.get("year", ""),
            "trackCount": album.get("trackCount", 0),
            "thumbnail": album.get("thumbnails", [{}])[-1].get("url", "") if album.get("thumbnails") else "",
            "tracks": tracks,
        }
        print(json.dumps(result, ensure_ascii=False))
    except Exception as e:
        print(json.dumps({"error": str(e)}))

def get_artist_albums(browse_id: str):
    yt = YTMusic()
    try:
        artist = yt.get_artist(browse_id)
        artist_name = artist.get("name", "")
        albums_raw  = artist.get("albums",  {}).get("results", [])
        singles_raw = artist.get("singles", {}).get("results", []) if len(albums_raw) < 3 else []
        output = []
        for item in albums_raw + singles_raw:
            year = item.get("year") or item.get("type", "")
            output.append({
                "type": "album",
                "browseId": item.get("browseId", ""),
                "title": item.get("title", ""),
                "artist": artist_name,
                "year": year,
                "trackCount": item.get("trackCount", 0),
                "thumbnail": item.get("thumbnails", [{}])[-1].get("url", "") if item.get("thumbnails") else "",
            })
        print(json.dumps(output, ensure_ascii=False))
    except Exception as e:
        print(json.dumps({"error": str(e)}))

def get_playlist(playlist_id: str, limit: int = 200):
    yt = YTMusic()
    try:
        pl = yt.get_playlist(playlist_id, limit=limit)
        tracks = []
        for i, track in enumerate(pl.get("tracks", [])):
            if not track.get("videoId"):
                continue
            tracks.append({
                "videoId": track.get("videoId", ""),
                "title": track.get("title", ""),
                "artist": ", ".join([a["name"] for a in track.get("artists", [])]) if track.get("artists") else "",
                "album": track.get("album", {}).get("name", "") if track.get("album") else "",
                "duration": track.get("duration", ""),
                "thumbnail": track.get("thumbnails", [{}])[-1].get("url", "") if track.get("thumbnails") else "",
                "trackNumber": i + 1,
            })
        result = {
            "type": "playlist",
            "playlistId": playlist_id,
            "title": pl.get("title", "Playlist"),
            "description": pl.get("description", ""),
            "trackCount": pl.get("trackCount", len(tracks)),
            "thumbnail": pl.get("thumbnails", [{}])[-1].get("url", "") if pl.get("thumbnails") else "",
            "tracks": tracks,
        }
        print(json.dumps(result, ensure_ascii=False))
    except Exception as e:
        print(json.dumps({"error": str(e)}))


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

def get_suggestions(query: str):
    yt = YTMusic()
    try:
        suggestions = yt.get_search_suggestions(query)
        print(json.dumps(suggestions, ensure_ascii=False))
    except Exception as e:
        print(json.dumps([]))

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("query", nargs="?", default="")
    parser.add_argument("--type", default="songs", choices=["songs", "albums", "artists"])
    parser.add_argument("--limit", type=int, default=10)
    parser.add_argument("--album-tracks",  metavar="BROWSE_ID")
    parser.add_argument("--artist-albums", metavar="BROWSE_ID")
    parser.add_argument("--playlist",      metavar="PLAYLIST_ID")
    parser.add_argument("--suggestions",   metavar="QUERY")
    parser.add_argument("--related",       metavar="BROWSE_ID")

    args = parser.parse_args()

    if args.related:
        get_related(args.related)
    elif args.album_tracks:
        get_album_tracks(args.album_tracks)
    elif args.artist_albums:
        get_artist_albums(args.artist_albums)
    elif args.playlist:
        get_playlist(args.playlist, limit=500)
    elif args.suggestions:
        get_suggestions(args.suggestions)
    elif args.query:
        search(args.query, args.type, args.limit)
    else:
        print(json.dumps([]))
