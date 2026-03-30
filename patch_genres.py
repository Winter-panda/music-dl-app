#!/usr/bin/env python3
"""Patch page.tsx to add genres donut/bar chart in stats section."""

FILE = '/home/lesoudeer/music-dl-app/app/page.tsx'

with open(FILE, 'r') as f:
    content = f.read()

# Ajouter topGenres et genresReady dans l'interface StatsData
content = content.replace(
    """  disk: {
    musicSize: string; musicSizeRaw: number;
    total: string; totalRaw: number;
    used: string; percent: number;
  };
  activeDownloads: number;
}""",
    """  topGenres: { name: string; count: number }[];
  genresReady: boolean;
  disk: {
    musicSize: string; musicSizeRaw: number;
    total: string; totalRaw: number;
    used: string; percent: number;
  };
  activeDownloads: number;
}"""
)

# Ajouter le bloc genres après le bloc top artistes dans le JSX
genres_jsx = """
                {/* Genres */}
                {stats.genresReady && stats.topGenres.length > 0 && (
                  <div style={{ background: 'var(--s1)', border: '1px solid var(--border)', borderRadius: '6px', padding: '10px 12px', marginTop: '8px' }}>
                    <div style={{ fontSize: '9px', color: 'var(--dim)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '10px' }}>Genres de ta bibliothèque</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {stats.topGenres.map((g, i) => {
                        const colors = ['#6e56cf','#00c9a7','#ffd93d','#ff6b6b','#4ecdc4','#ff9f43','#a29bfe','#fd79a8'];
                        const color  = colors[i % colors.length];
                        const pct    = Math.round((g.count / stats.topGenres[0].count) * 100);
                        return (
                          <div key={g.name} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: color, flexShrink: 0 }} />
                            <div style={{ flex: 1, height: '6px', background: 'var(--border)', borderRadius: '3px', overflow: 'hidden' }}>
                              <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: '3px', transition: 'width 0.6s ease' }} />
                            </div>
                            <span style={{ fontSize: '11px', color: 'var(--text)', minWidth: '90px' }}>{g.name}</span>
                            <span style={{ fontSize: '10px', color: 'var(--dim)', flexShrink: 0 }}>{g.count}</span>
                          </div>
                        );
                      })}
                    </div>
                    <div style={{ fontSize: '9px', color: 'var(--dim)', marginTop: '8px' }}>
                      Basé sur {Object.keys(stats.topGenres).length > 0 ? 'l\'analyse de ta bibliothèque' : '...'}
                    </div>
                  </div>
                )}
                {!stats.genresReady && (
                  <div style={{ background: 'var(--s1)', border: '1px solid var(--border)', borderRadius: '6px', padding: '10px 12px', marginTop: '8px', fontSize: '10px', color: 'var(--dim)' }}>
                    ⟳ Analyse des genres en cours... Lance <code>python3 scripts/fetch_genres.py &amp;</code> pour accélérer.
                  </div>
                )}
"""

# Insérer après le bloc top artistes, avant l'histogramme
content = content.replace(
    "                {/* Historique 30j */}",
    genres_jsx + "\n                {/* Historique 30j */}"
)

with open(FILE, 'w') as f:
    f.write(content)
print('OK')
