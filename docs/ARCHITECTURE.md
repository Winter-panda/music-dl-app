# Architecture technique — MusicDL

## Vue d'ensemble

```
┌─────────────────────────────────────────────────────────┐
│                     Navigateur / Mobile                  │
│                    (PWA — Next.js SSR)                   │
└──────────────┬──────────────────────────┬────────────────┘
               │ HTTP / SSE               │ HTTP
               ▼                          ▼
┌─────────────────────────┐   ┌───────────────────────────┐
│    Next.js App Router   │   │      Jellyfin Media       │
│    (Node.js — port 3000)│   │      Server               │
│                         │   └───────────────────────────┘
│  ┌──────────────────┐   │
│  │   Middleware     │   │
│  │  (auth PIN/HMAC) │   │
│  └──────────────────┘   │
│                         │
│  ┌──────────────────┐   │
│  │   API Routes     │   │
│  │  /api/auth       │   │
│  │  /api/search     │   │
│  │  /api/download   │   │
│  │  /api/status     │   │
│  │  /api/library    │   │
│  │  /api/cover      │   │
│  │  /api/preview    │   │
│  │  /api/stats      │   │
│  │  /api/settings   │   │
│  │  /api/reco       │   │
│  │  /api/suggestions│   │
│  │  /api/ytdlp      │   │
│  └────────┬─────────┘   │
│           │              │
│  ┌────────▼─────────┐   │
│  │      lib/        │   │
│  │  queue.ts        │   │
│  │  downloader.ts   │   │
│  │  auth.ts         │   │
│  │  stats.ts        │   │
│  │  claude.ts       │   │
│  └────────┬─────────┘   │
└───────────┼─────────────┘
            │ spawn()
     ┌──────┴──────┐
     │             │
     ▼             ▼
┌─────────┐  ┌──────────────┐
│  yt-dlp │  │ Python       │
│ (audio) │  │ scripts/     │
└────┬────┘  │ search.py    │
     │       │ fetch_genres │
     │       │ export_cookie│
     │       └──────┬───────┘
     │              │
     ▼              ▼
┌─────────┐  ┌──────────────┐
│Filesystem│  │ ytmusicapi   │
│/Musique  │  │ YouTube Music│
└─────────┘  └──────────────┘
```

---

## Flux de téléchargement

```
1. Client → POST /api/download { videoId | browseId }
2. Server → crée un DownloadJob (UUID) dans la queue
3. Server → spawn yt-dlp en background
4. yt-dlp → télécharge + convertit en FLAC + embed métadonnées
5. Server → met à jour le job (progress 0→100)
6. Client ← SSE /api/status (progression temps réel)
7. Server → trigger scan Jellyfin (POST /Items/{id}/Refresh)
8. Jellyfin → détecte les nouveaux fichiers
```

---

## Flux d'authentification

```
1. Client → POST /api/auth { pin }
2. Server → vérifie pin === APP_PIN
3. Server → génère token = HMAC-SHA256(pin, SESSION_SECRET)
4. Server → set cookie httpOnly { musicdl_auth: token }
5. Middleware → vérifie timingSafeEqual(token, HMAC(PIN, SECRET))
6. Accès autorisé ou redirect /login
```

Rate-limiting : 5 tentatives / 15 min par IP.

---

## Structure des fichiers

```
music-dl-app/
│
├── app/                          # Next.js App Router
│   ├── layout.tsx                # Layout racine + fonts
│   ├── page.tsx                  # Page principale (Search + Queue)
│   ├── globals.css               # Design system (CSS variables)
│   ├── login/page.tsx            # Page d'authentification PIN
│   ├── library/page.tsx          # Bibliothèque locale
│   ├── settings/page.tsx         # Paramètres (format, qualité...)
│   └── api/
│       ├── auth/route.ts         # POST login / DELETE logout
│       ├── search/route.ts       # GET recherche YTMusic + Claude
│       ├── download/route.ts     # POST/DELETE/PATCH/GET jobs
│       ├── status/route.ts       # GET SSE progression
│       ├── library/route.ts      # GET scan dossier musique
│       ├── cover/route.ts        # GET pochette album
│       ├── preview/route.ts      # GET stream audio (proxy)
│       ├── stats/route.ts        # GET statistiques
│       ├── settings/route.ts     # GET/POST/PUT paramètres
│       ├── reco/route.ts         # GET suggestions artistes
│       ├── suggestions/route.ts  # GET autocomplete recherche
│       └── ytdlp/route.ts        # GET version / POST update
│
├── lib/
│   ├── auth.ts                   # HMAC token sign/verify
│   ├── stats.ts                  # recordDownload()
│   ├── queue.ts                  # DownloadQueue (EventEmitter)
│   ├── downloader.ts             # downloadTrack() / downloadAlbum()
│   └── claude.ts                 # enrichQuery() via Anthropic SDK
│
├── scripts/
│   ├── search.py                 # ytmusicapi — recherche/albums/artistes
│   ├── fetch_genres.py           # Genres depuis YTMusic → .genres.json
│   └── export_cookies.py        # Export cookies Chromium → cookies.txt
│
├── public/
│   ├── manifest.json             # PWA manifest
│   ├── icon-192.png
│   └── icon-512.png
│
├── middleware.ts                 # Auth guard (toutes les routes)
├── next.config.mjs               # Config Next.js + security headers
├── .env.local                    # Variables d'environnement (gitignored)
├── .env.local.example            # Template variables
├── .queue.json                   # Persistance queue (gitignored)
├── .stats.json                   # Historique téléchargements (gitignored)
├── .genres.json                  # Cache genres (gitignored)
└── cookies.txt                   # Cookies YouTube (gitignored)
```

---

## Persistance des données

| Fichier | Contenu | Gitignored |
|---------|---------|-----------|
| `.queue.json` | État de la file de téléchargement | ✅ |
| `.stats.json` | Historique 90 jours de téléchargements | ✅ |
| `.genres.json` | Cache genres par artiste | ✅ |
| `cookies.txt` | Cookies YouTube Music | ✅ |
| `.env.local` | Secrets et configuration | ✅ |

---

## Sécurité

| Mesure | Implémentation |
|--------|---------------|
| Auth PIN | HMAC-SHA256 + timingSafeEqual |
| Rate limiting | 5 req / 15 min par IP (en mémoire) |
| Path traversal | Vérification préfixe + `path.sep` |
| Injection commandes | `execFileSync(cmd, [args])` — pas de shell |
| Validation inputs | Regex sur videoId, browseId, settings |
| Security headers | X-Frame-Options, X-Content-Type-Options... |
| Cookies | httpOnly, sameSite=lax |
