#!/usr/bin/env python3
"""Patch downloader.ts to record downloads in stats."""

FILE = '/home/lesoudeer/music-dl-app/lib/downloader.ts'

with open(FILE, 'r') as f:
    content = f.read()

# Ajouter l'import recordDownload
content = content.replace(
    "import { queue } from './queue';",
    "import { queue } from './queue';\nimport { recordDownload } from '../app/api/stats/route';"
)

# Enregistrer après DL track réussi
content = content.replace(
    "queue.update(jobId, { status: 'done', progress: 100, completedAt: new Date(), outputPath: albumDir });\n        await triggerJellyfinScan();\n        resolve();",
    "queue.update(jobId, { status: 'done', progress: 100, completedAt: new Date(), outputPath: albumDir });\n        recordDownload(artist, title, 'track');\n        await triggerJellyfinScan();\n        resolve();"
)

# Enregistrer après DL album réussi
content = content.replace(
    "queue.update(jobId, {\n      status: 'done', progress: 100,\n      currentTrack: undefined,\n      completedAt: new Date(), outputPath: albumDir,\n    });\n    // Scan Jellyfin une seule fois après tout l'album\n    await triggerJellyfinScan();",
    "queue.update(jobId, {\n      status: 'done', progress: 100,\n      currentTrack: undefined,\n      completedAt: new Date(), outputPath: albumDir,\n    });\n    recordDownload(artist, albumTitle, 'album');\n    // Scan Jellyfin une seule fois après tout l'album\n    await triggerJellyfinScan();"
)

with open(FILE, 'w') as f:
    f.write(content)
print('OK')
