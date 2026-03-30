# Référence API — MusicDL

Toutes les routes sont protégées par le middleware d'authentification PIN sauf `/api/auth` et `/login`.

Base URL : `http://localhost:3000`

---

## Authentification

### POST /api/auth
Connexion par PIN.

**Body**
```json
{ "pin": "123456" }
```

**Réponses**
| Code | Description |
|------|-------------|
| 200 | `{ "ok": true }` + cookie `musicdl_auth` |
| 401 | `{ "error": "PIN incorrect" }` |
| 429 | `{ "error": "Trop de tentatives. Réessayez dans Xs." }` |

---

### DELETE /api/auth
Déconnexion — supprime le cookie.

**Réponse** : `{ "ok": true }`

---

## Recherche

### GET /api/search
Recherche sur YouTube Music, enrichie par Claude.

**Paramètres**
| Param | Type | Description |
|-------|------|-------------|
| `q` | string | Requête de recherche |
| `type` | `songs\|albums\|artists` | Type de résultat (défaut: `songs`) |
| `browseId` | string | ID album — retourne les pistes |
| `artistId` | string | ID artiste — retourne ses albums |
| `playlistId` | string | ID playlist — retourne les pistes |

**Réponse (recherche)**
```json
{
  "results": [...],
  "enriched": {
    "searchTerms": ["terme1"],
    "suggestedType": "songs",
    "intent": "description",
    "tips": "conseil"
  },
  "originalQuery": "ma recherche"
}
```

---

### GET /api/suggestions
Autocomplétion de recherche.

**Paramètres** : `q` (string, min 2 chars)

**Réponse** : `{ "suggestions": ["suggestion1", "suggestion2"] }`

---

## Téléchargement

### POST /api/download
Ajoute un téléchargement à la file.

**Body (track)**
```json
{
  "type": "track",
  "videoId": "dQw4w9WgXcQ",
  "title": "Never Gonna Give You Up",
  "artist": "Rick Astley",
  "album": "Whenever You Need Somebody",
  "thumbnail": "https://..."
}
```

**Body (album)**
```json
{
  "type": "album",
  "browseId": "MPREb_xxx",
  "title": "Album Title",
  "artist": "Artist Name",
  "thumbnail": "https://...",
  "tracks": [
    { "videoId": "xxx", "title": "Track 1", "trackNumber": 1 }
  ]
}
```

**Réponses**
| Code | Description |
|------|-------------|
| 200 | `{ "jobId": "uuid", "message": "..." }` |
| 400 | videoId ou browseId manquant |
| 409 | Déjà en file d'attente |

---

### GET /api/download
Liste tous les jobs.

**Réponse** : `{ "jobs": [DownloadJob, ...] }`

---

### DELETE /api/download?id=uuid
Annule un job en cours.

---

### PATCH /api/download?id=uuid
Relance un job en erreur ou annulé.

---

### GET /api/status
Stream SSE de la progression de tous les jobs.

**Headers** : `Content-Type: text/event-stream`

**Format** : `data: [DownloadJob, ...]\n\n`

---

## Bibliothèque

### GET /api/library
Scanne le dossier `JELLYFIN_MUSIC_PATH` et retourne la structure.

**Réponse**
```json
{
  "library": [
    {
      "name": "Artiste",
      "albums": [
        {
          "name": "Album",
          "tracks": 12,
          "cover": "/chemin/cover.jpg",
          "albumPath": "/chemin/album",
          "trackList": [...]
        }
      ],
      "totalTracks": 42
    }
  ],
  "artists": ["Artiste 1", ...],
  "albums": ["Album 1", ...],
  "stats": { "artists": 10, "albums": 50, "tracks": 500 }
}
```

---

## Covers

### GET /api/cover?path=/chemin/image.jpg
Sert une image de pochette directement.

### GET /api/cover?album=/chemin/dossier
Cherche et retourne la pochette d'un album (image fichier ou embarquée dans les métadonnées audio).

---

## Preview

### GET /api/preview?videoId=dQw4w9WgXcQ
Proxy du stream audio YouTube Music vers le navigateur. Supporte les requêtes `Range`.

---

## Statistiques

### GET /api/stats

**Réponse**
```json
{
  "today": 3,
  "total": 150,
  "topArtists": [{ "name": "Artist", "count": 10 }],
  "history": [{ "date": "2026-03-30", "count": 3 }],
  "topGenres": [{ "name": "Rock", "count": 25 }],
  "genresReady": true,
  "disk": {
    "musicSize": "45.2 Go",
    "total": "500 Go",
    "used": "120 Go",
    "percent": 9
  },
  "activeDownloads": 1
}
```

---

## Paramètres

### GET /api/settings
Retourne les paramètres configurables (jamais les secrets).

**Réponse**
```json
{
  "settings": {
    "AUDIO_FORMAT": "flac",
    "AUDIO_QUALITY": "0",
    "JELLYFIN_MUSIC_PATH": "/var/mnt/...",
    "YT_DLP_PATH": "yt-dlp"
  },
  "cookiesExist": true,
  "cookiesAge": 12
}
```

---

### POST /api/settings
Met à jour les paramètres.

**Body** : `{ "AUDIO_FORMAT": "mp3", "AUDIO_QUALITY": "5" }`

Valeurs acceptées :
- `AUDIO_FORMAT` : `flac`, `mp3`, `m4a`, `ogg`, `opus`, `wav`
- `AUDIO_QUALITY` : `0`–`9`
- `JELLYFIN_MUSIC_PATH` : chemin absolu
- `YT_DLP_PATH` : chemin ou nom de commande

---

### PUT /api/settings
Rafraîchit les cookies YouTube manuellement.

---

## Recommandations

### GET /api/reco
Suggestions d'artistes basées sur la bibliothèque locale.

**Paramètres** : `refresh=1` pour forcer le rechargement (cache 6h)

---

## yt-dlp

### GET /api/ytdlp
Retourne les versions installée et disponible.

**Réponse** : `{ "current": "2026.01.01", "latest": "2026.03.30", "upToDate": false }`

---

### POST /api/ytdlp
Met à jour yt-dlp.

**Body** : `{ "action": "update" }`

---

## Types

### DownloadJob

```typescript
{
  id: string;
  type: 'track' | 'album';
  title: string;
  artist: string;
  thumbnail?: string;
  videoId?: string;
  browseId?: string;
  status: 'queued' | 'downloading' | 'processing' | 'done' | 'error' | 'cancelled';
  progress: number;        // 0-100
  currentTrack?: string;   // piste en cours (album)
  error?: string;
  createdAt: string;       // ISO date
  completedAt?: string;
  outputPath?: string;
}
```
