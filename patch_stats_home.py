#!/usr/bin/env python3
"""Patch page.tsx to add stats section below library tiles."""

FILE = '/home/lesoudeer/music-dl-app/app/page.tsx'

with open(FILE, 'r') as f:
    content = f.read()

# 1. Ajouter interface Stats
stats_interface = """
interface StatsData {
  today: number;
  total: number;
  topArtists: { name: string; count: number }[];
  history: { date: string; count: number }[];
  disk: {
    musicSize: string; musicSizeRaw: number;
    total: string; totalRaw: number;
    used: string; percent: number;
  };
  activeDownloads: number;
}
"""
content = content.replace(
    "interface PreviewItem {",
    stats_interface + "\ninterface PreviewItem {"
)

# 2. Ajouter état stats
content = content.replace(
    "  const [libAlbums, setLibAlbums]       = useState<string[]>([]);",
    "  const [libAlbums, setLibAlbums]       = useState<string[]>([]);\n  const [stats, setStats]               = useState<StatsData | null>(null);"
)

# 3. Charger et rafraîchir les stats toutes les 30s
stats_effect = """
  useEffect(() => {
    const fetchStats = () => {
      fetch('/api/stats').then(r => r.json()).then(d => setStats(d)).catch(() => {});
    };
    fetchStats();
    const interval = setInterval(fetchStats, 30000);
    return () => clearInterval(interval);
  }, []);
"""
content = content.replace(
    "  useEffect(() => {\n    const es = new EventSource('/api/status');",
    stats_effect + "\n  useEffect(() => {\n    const es = new EventSource('/api/status');"
)

# 4. Ajouter la section stats dans le JSX après les tuiles bibliothèque
stats_jsx = """
            {/* Stats */}
            {!query && stats && (
              <div style={{ marginBottom: '24px', animation: 'fade-in 0.3s ease' }}>
                {/* Ligne 1 : chiffres clés */}
                <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                  {[
                    { label: 'Aujourd\'hui', value: stats.today, icon: '↓', color: '#6e56cf' },
                    { label: 'Total DL', value: stats.total, icon: '✓', color: '#00c9a7' },
                    { label: 'En cours', value: stats.activeDownloads, icon: '⟳', color: '#ffd93d' },
                  ].map(s => (
                    <div key={s.label} style={{
                      flex: 1, background: 'var(--s1)', border: '1px solid var(--border)',
                      borderRadius: '6px', padding: '10px 12px',
                      display: 'flex', alignItems: 'center', gap: '10px',
                    }}>
                      <span style={{ fontSize: '18px', color: s.color }}>{s.icon}</span>
                      <div>
                        <div style={{ fontSize: '18px', fontWeight: 700, color: s.color, fontFamily: 'var(--font-mono)', lineHeight: 1 }}>{s.value}</div>
                        <div style={{ fontSize: '9px', color: 'var(--dim)', textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: '2px' }}>{s.label}</div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Ligne 2 : disque + top artistes */}
                <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                  {/* Disque */}
                  <div style={{ flex: 1, background: 'var(--s1)', border: '1px solid var(--border)', borderRadius: '6px', padding: '10px 12px' }}>
                    <div style={{ fontSize: '9px', color: 'var(--dim)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '6px' }}>Stockage musique</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
                      <span style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text)', fontFamily: 'var(--font-mono)' }}>{stats.disk.musicSize}</span>
                      <span style={{ fontSize: '10px', color: 'var(--dim)' }}>/ {stats.disk.total}</span>
                    </div>
                    <div style={{ height: '4px', background: 'var(--border)', borderRadius: '2px', overflow: 'hidden' }}>
                      <div style={{ width: `${Math.min(stats.disk.percent * 3, 100)}%`, height: '100%', background: 'linear-gradient(90deg, #6e56cf, #00c9a7)', borderRadius: '2px', transition: 'width 0.5s ease' }} />
                    </div>
                    <div style={{ fontSize: '9px', color: 'var(--dim)', marginTop: '4px' }}>{stats.disk.percent}% du disque utilisé par la musique</div>
                  </div>

                  {/* Top artistes */}
                  {stats.topArtists.length > 0 && (
                    <div style={{ flex: 1, background: 'var(--s1)', border: '1px solid var(--border)', borderRadius: '6px', padding: '10px 12px' }}>
                      <div style={{ fontSize: '9px', color: 'var(--dim)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '6px' }}>Top artistes téléchargés</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {stats.topArtists.slice(0, 3).map((a, i) => (
                          <div key={a.name} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '9px', color: 'var(--dim)', width: '12px' }}>{i + 1}</span>
                            <div style={{ flex: 1, height: '4px', background: 'var(--border)', borderRadius: '2px', overflow: 'hidden' }}>
                              <div style={{ width: `${Math.round((a.count / stats.topArtists[0].count) * 100)}%`, height: '100%', background: i === 0 ? '#6e56cf' : i === 1 ? '#00c9a7' : '#ffd93d', borderRadius: '2px' }} />
                            </div>
                            <span style={{ fontSize: '10px', color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100px' }}>{a.name}</span>
                            <span style={{ fontSize: '9px', color: 'var(--dim)', flexShrink: 0 }}>{a.count}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Historique 30j */}
                {stats.history.some(h => h.count > 0) && (
                  <div style={{ background: 'var(--s1)', border: '1px solid var(--border)', borderRadius: '6px', padding: '10px 12px' }}>
                    <div style={{ fontSize: '9px', color: 'var(--dim)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px' }}>Activité — 30 derniers jours</div>
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height: '40px' }}>
                      {(() => {
                        const maxCount = Math.max(...stats.history.map(h => h.count), 1);
                        return stats.history.map((h, i) => (
                          <div key={h.date} title={`${h.date}: ${h.count} DL`} style={{
                            flex: 1, borderRadius: '2px 2px 0 0',
                            height: h.count === 0 ? '2px' : `${Math.max(Math.round((h.count / maxCount) * 100), 8)}%`,
                            background: h.count === 0 ? 'var(--border)' : `rgba(110,86,207,${0.4 + (h.count / maxCount) * 0.6})`,
                            transition: 'height 0.3s ease',
                            cursor: 'default',
                          }} />
                        ));
                      })()}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
                      <span style={{ fontSize: '9px', color: 'var(--dim)' }}>{stats.history[0]?.date}</span>
                      <span style={{ fontSize: '9px', color: 'var(--dim)' }}>aujourd'hui</span>
                    </div>
                  </div>
                )}
              </div>
            )}

"""

content = content.replace(
    "            {/* Suggestions personnalisées */}",
    stats_jsx + "            {/* Suggestions personnalisées */}"
)

with open(FILE, 'w') as f:
    f.write(content)
print('OK')
