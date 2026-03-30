# Guide d'installation — MusicDL

## Environnement cible

Ce guide est écrit pour **Bazzite** (OS immuable basé sur Fedora Silverblue) mais s'applique à tout Linux avec les adaptations nécessaires.

---

## 1. Prérequis système

### Node.js (via Homebrew)

```bash
brew install node
```

Vérification :
```bash
node --version  # ≥ 18
```

### Python + dépendances

```bash
pip install ytmusicapi mutagen browser-cookie3 --break-system-packages
```

### yt-dlp

```bash
sudo curl -L https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
  -o /usr/local/bin/yt-dlp
sudo chmod a+rx /usr/local/bin/yt-dlp
```

### ffmpeg

Sur Bazzite (filesystem immuable), installer via Distrobox :

```bash
distrobox create --name tools --image ubuntu:24.04
distrobox enter tools
sudo apt install -y ffmpeg
```

Ou via Homebrew :
```bash
brew install ffmpeg
```

---

## 2. Installation de l'application

```bash
git clone https://github.com/lesoudeer/music-dl-app.git
cd music-dl-app
npm install
```

---

## 3. Configuration

```bash
cp .env.local.example .env.local
nano .env.local
```

### Variables requises

| Variable | Description | Exemple |
|----------|-------------|---------|
| `ANTHROPIC_API_KEY` | Clé API Anthropic | `sk-ant-...` |
| `JELLYFIN_MUSIC_PATH` | Chemin dossier musique | `/var/mnt/stockage/Musique` |
| `APP_PIN` | PIN de connexion (6 chiffres) | `123456` |
| `SESSION_SECRET` | Secret HMAC (64 hex chars) | voir ci-dessous |

### Variables optionnelles

| Variable | Description | Défaut |
|----------|-------------|--------|
| `YT_DLP_PATH` | Chemin yt-dlp | `yt-dlp` |
| `PYTHON_PATH` | Chemin python | `python3` |
| `AUDIO_FORMAT` | Format audio | `flac` |
| `AUDIO_QUALITY` | Qualité (0=meilleure) | `0` |
| `JELLYFIN_URL` | URL Jellyfin | `http://localhost:8096` |
| `JELLYFIN_API_KEY` | Clé API Jellyfin | — |
| `JELLYFIN_LIBRARY_ID` | ID bibliothèque Jellyfin | — |

### Générer SESSION_SECRET

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## 4. Build

```bash
npm run build
```

---

## 5. Service systemd (démarrage automatique)

### Copier l'env dans un emplacement accessible

```bash
sudo mkdir -p /etc/musicdl
sudo cp .env.local /etc/musicdl/env
sudo chmod 600 /etc/musicdl/env
sudo chown $USER:$USER /etc/musicdl/env
```

### Créer le service utilisateur

```bash
mkdir -p ~/.config/systemd/user

# Adapter NODE_PATH et NEXT_PATH selon votre installation
NODE_PATH=$(readlink -f $(which node))
NEXT_PATH=$(pwd)/node_modules/.bin/next
APP_PATH=$(pwd)

tee ~/.config/systemd/user/musicdl.service << EOF
[Unit]
Description=MusicDL App
After=network.target

[Service]
Type=simple
WorkingDirectory=${APP_PATH}
ExecStart=${NODE_PATH} ${NEXT_PATH} start
Restart=on-failure
RestartSec=5
Environment=PATH=$(dirname $NODE_PATH):/usr/local/bin:/usr/bin
Environment=NODE_ENV=production
EnvironmentFile=/etc/musicdl/env

[Install]
WantedBy=default.target
EOF
```

### Activer et démarrer

```bash
loginctl enable-linger $USER
systemctl --user daemon-reload
systemctl --user enable musicdl
systemctl --user start musicdl
systemctl --user status musicdl
```

### Commandes utiles

```bash
# Logs en temps réel
journalctl --user -u musicdl -f

# Redémarrer après un build
npm run build && systemctl --user restart musicdl

# Arrêter
systemctl --user stop musicdl
```

---

## 6. Cookies YouTube (optionnel)

Pour contourner les limitations de débit YouTube Music :

```bash
# Exporter les cookies depuis Chromium
python3 scripts/export_cookies.py
```

Le fichier `cookies.txt` est automatiquement rafraîchi toutes les 30 minutes.

---

## 7. Intégration Jellyfin

1. Dans Jellyfin → **Tableau de bord → Bibliothèques**
2. Ajouter une bibliothèque **Musique**
3. Pointer vers `JELLYFIN_MUSIC_PATH`
4. Renseigner `JELLYFIN_URL`, `JELLYFIN_API_KEY` et `JELLYFIN_LIBRARY_ID` dans `.env.local`

Structure générée automatiquement :
```
JELLYFIN_MUSIC_PATH/
└── Artiste/
    └── Album (Année)/
        ├── 01 - Titre.flac
        └── cover.jpg
```

---

## 8. Accès mobile (PWA)

L'application est installable comme PWA sur iOS et Android.

1. Ouvre `http://<IP_DE_TA_MACHINE>:3000` dans Safari/Chrome
2. **Partager → Sur l'écran d'accueil** (iOS) ou **Installer l'application** (Android)

Pour autoriser l'accès réseau :
```bash
sudo firewall-cmd --add-port=3000/tcp --permanent
sudo firewall-cmd --reload
```
