#!/usr/bin/env python3
"""Patch settings/page.tsx to add yt-dlp version check and update button."""

FILE = '/home/lesoudeer/music-dl-app/app/settings/page.tsx'

with open(FILE, 'r') as f:
    content = f.read()

# Ajouter l'état ytdlp
content = content.replace(
    "  const [saving, setSaving]             = useState(false);",
    """  const [saving, setSaving]             = useState(false);
  const [ytdlpVersion, setYtdlpVersion] = useState<{current:string;latest:string;upToDate:boolean}|null>(null);
  const [updating, setUpdating]         = useState(false);
  const [updateLog, setUpdateLog]       = useState('');"""
)

# Charger la version au mount
content = content.replace(
    "    fetch('/api/settings').then(r => r.json()).then(d => {",
    """    fetch('/api/ytdlp').then(r => r.json()).then(d => setYtdlpVersion(d)).catch(() => {});

    fetch('/api/settings').then(r => r.json()).then(d => {"""
)

# Fonction update
content = content.replace(
    "  const logout = async () => {",
    """  const updateYtdlp = async () => {
    setUpdating(true); setUpdateLog('');
    try {
      const res = await fetch('/api/ytdlp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'update' }) });
      const d   = await res.json();
      if (res.ok) {
        setYtdlpVersion(v => v ? { ...v, current: d.version, upToDate: true } : null);
        setUpdateLog('Mise à jour réussie → ' + d.version);
      } else {
        setUpdateLog('Erreur : ' + (d.error || 'inconnue'));
      }
    } catch (e) { setUpdateLog('Erreur réseau'); }
    finally { setUpdating(false); }
  };

  const logout = async () => {"""
)

# Ajouter la section yt-dlp avant le bouton sauvegarder
content = content.replace(
    "        {/* Erreur + Save */}",
    """        {/* yt-dlp */}
        <Section title="yt-dlp">
          <div style={{ background: 'var(--s1)', border: `1px solid ${ytdlpVersion?.upToDate ? 'rgba(0,201,167,0.3)' : 'rgba(255,211,61,0.3)'}`, borderRadius: '6px', padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 500, color: ytdlpVersion?.upToDate ? '#00c9a7' : '#ffd93d' }}>
                {ytdlpVersion ? (ytdlpVersion.upToDate ? '✓ À jour' : '⚠ Mise à jour disponible') : 'Chargement...'}
              </div>
              <div style={{ fontSize: '10px', color: 'var(--dim)', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                {ytdlpVersion ? `Version actuelle : ${ytdlpVersion.current}` : ''}
                {ytdlpVersion && !ytdlpVersion.upToDate ? ` → ${ytdlpVersion.latest}` : ''}
              </div>
              {updateLog && <div style={{ fontSize: '10px', color: '#00c9a7', marginTop: '4px' }}>{updateLog}</div>}
            </div>
            <button onClick={updateYtdlp} disabled={updating || ytdlpVersion?.upToDate === true} style={{
              background: updating ? 'var(--accent-dim)' : 'var(--accent)',
              border: 'none', borderRadius: '4px', color: '#fff',
              fontSize: '10px', letterSpacing: '0.08em', textTransform: 'uppercase',
              padding: '6px 12px', cursor: updating || ytdlpVersion?.upToDate ? 'not-allowed' : 'pointer',
              opacity: ytdlpVersion?.upToDate ? 0.5 : 1, flexShrink: 0,
            }}>
              {updating ? '···' : '↑ Mettre à jour'}
            </button>
          </div>
        </Section>

        {/* Erreur + Save */}"""
)

with open(FILE, 'w') as f:
    f.write(content)
print('OK')
