# MusicDL — Jellyfin Library Builder

> Application web personnelle pour rechercher et télécharger de la musique depuis YouTube Music en FLAC, directement intégrée dans une bibliothèque Jellyfin.

![Version](https://img.shields.io/badge/version-1.0.0-6e56cf)
![Next.js](https://img.shields.io/badge/Next.js-15-black)
![License](https://img.shields.io/badge/license-Private-red)

---

## Fonctionnalités

- Recherche de titres, albums et artistes via YouTube Music
- Téléchargement en FLAC (ou MP3/AAC configurable) via yt-dlp
- Enrichissement des requêtes par IA (Claude Anthropic)
- File d'attente avec progression en temps réel (SSE)
- Bibliothèque locale avec pochettes et métadonnées
- Suggestions d'artistes basées sur ta bibliothèque
- Scan automatique Jellyfin après téléchargement
- Authentification par PIN avec rate-limiting
- PWA — installable sur mobile

---

## Stack technique

| Couche | Technologie |
|--------|------------|
| Frontend | Next.js 15 (App Router) + React 19 |
| Backend | API Routes Next.js (Node.js) |
| Recherche | ytmusicapi (Python) |
| IA | Claude Sonnet (Anthropic SDK) |
| Téléchargement | yt-dlp + ffmpeg |
| Temps réel | Server-Sent Events (SSE) |
| Auth | PIN + cookie HMAC-SHA256 |

---

## Prérequis

- Node.js ≥ 18 (via Homebrew sur Bazzite)
- Python 3 + ytmusicapi + mutagen
- yt-dlp
- ffmpeg
- Jellyfin (optionnel — pour le scan automatique)

---

## Installation rapide

```bash
# 1. Cloner le repo
git clone https://github.com/lesoudeer/music-dl-app.git
cd music-dl-app

# 2. Installer les dépendances Node
npm install

# 3. Installer les dépendances Python
pip install ytmusicapi mutagen browser-cookie3 --break-system-packages

# 4. Configurer l'environnement
cp .env.local.example .env.local
nano .env.local

# 5. Builder et démarrer
npm run build
systemctl --user start musicdl
```

Voir le [Guide d'installation complet](docs/INSTALLATION.md) pour le détail.

---

## Documentation

- [Guide d'installation](docs/INSTALLATION.md)
- [Architecture technique](docs/ARCHITECTURE.md)
- [Référence API](docs/API.md)

---

## Usage légal

Ce projet est destiné à un **usage personnel et privé uniquement**.
Le téléchargement de contenu YouTube Music peut être contraire aux CGU de Google.
Utilisez uniquement pour de la musique dont vous possédez les droits.
