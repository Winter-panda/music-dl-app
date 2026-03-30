'use client';

import { useState, useEffect } from 'react';

interface Settings {
  AUDIO_FORMAT: string;
  AUDIO_QUALITY: string;
  JELLYFIN_MUSIC_PATH: string;
  YT_DLP_PATH: string;
}

const FORMAT_OPTIONS = [
  { value: 'flac', label: 'FLAC', desc: 'Lossless — qualité maximale' },
  { value: 'mp3',  label: 'MP3',  desc: 'Universel — compatible partout' },
  { value: 'opus', label: 'Opus', desc: 'Efficace — petit fichier' },
  { value: 'm4a',  label: 'M4A',  desc: 'Apple — compatible iOS' },
];

const QUALITY_OPTIONS = [
  { value: '0', label: 'Maximale', desc: 'Meilleure qualité disponible' },
  { value: '2', label: 'Haute',    desc: '~256kbps' },
  { value: '5', label: 'Moyenne',  desc: '~128kbps' },
  { value: '9', label: 'Basse',    desc: 'Fichiers plus légers' },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: '28px' }}>
      <div style={{
        fontSize: '9px', letterSpacing: '0.12em', textTransform: 'uppercase',
        color: 'var(--dim)', marginBottom: '12px',
        display: 'flex', alignItems: 'center', gap: '10px',
      }}>
        {title}
        <div style={{ flex: 1, height: '1px', background: 'var(--border)' }} />
      </div>
      {children}
    </div>
  );
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings>({
    AUDIO_FORMAT: 'flac', AUDIO_QUALITY: '0',
    JELLYFIN_MUSIC_PATH: '', YT_DLP_PATH: 'yt-dlp',
  });
  const [cookiesExist, setCookiesExist] = useState(false);
  const [cookiesAge, setCookiesAge]     = useState<number | null>(null);
  const [saving, setSaving]             = useState(false);
  const [ytdlpVersion, setYtdlpVersion] = useState<{current:string;latest:string;upToDate:boolean}|null>(null);
  const [updating, setUpdating]         = useState(false);
  const [updateLog, setUpdateLog]       = useState('');
  const [refreshing, setRefreshing]     = useState(false);
  const [saved, setSaved]               = useState(false);
  const [error, setError]               = useState('');

  useEffect(() => {
    fetch('/api/ytdlp').then(r => r.json()).then(d => setYtdlpVersion(d)).catch(() => {});

    fetch('/api/settings').then(r => r.json()).then(d => {
      if (d.settings) setSettings(s => ({ ...s, ...d.settings }));
      setCookiesExist(d.cookiesExist);
      setCookiesAge(d.cookiesAge);
    }).catch(() => {});
  }, []);

  const save = async () => {
    setSaving(true); setError(''); setSaved(false);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      if (!res.ok) throw new Error('Erreur sauvegarde');
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e) { setError(String(e)); }
    finally { setSaving(false); }
  };

  const refreshCookies = async () => {
    setRefreshing(true); setError('');
    try {
      const res = await fetch('/api/settings', { method: 'PUT' });
      const d   = await res.json();
      if (!res.ok) throw new Error(d.error || 'Erreur');
      setCookiesExist(true);
      setCookiesAge(d.cookiesAge);
    } catch (e) { setError(String(e)); }
    finally { setRefreshing(false); }
  };

  const updateYtdlp = async () => {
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

  const logout = async () => {
    await fetch('/api/auth', { method: 'DELETE' });
    window.location.href = '/login';
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', fontFamily: 'var(--font-mono)' }}>
      {/* Header */}
      <header style={{
        background: 'rgba(8,8,16,0.94)', borderBottom: '1px solid var(--border)',
        padding: '12px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        position: 'sticky', top: 0, zIndex: 100, backdropFilter: 'blur(14px)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <a href="/" style={{
            color: 'var(--dim)', fontSize: '10px', letterSpacing: '0.08em',
            textDecoration: 'none', border: '1px solid var(--border)', borderRadius: '4px',
            padding: '4px 10px', transition: 'all 0.15s',
          }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--accent)'; (e.currentTarget as HTMLElement).style.color = 'var(--accent)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)'; (e.currentTarget as HTMLElement).style.color = 'var(--dim)'; }}
          >🏠 Accueil</a>
          <div>
            <div style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontSize: '18px', color: 'var(--accent)' }}>Paramètres</div>
            <div style={{ fontSize: '9px', color: 'var(--dim)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>MusicDL Configuration</div>
          </div>
        </div>
        <button onClick={logout} style={{
          background: 'transparent', border: '1px solid rgba(255,107,107,0.3)',
          borderRadius: '4px', color: '#ff6b6b', fontSize: '10px',
          letterSpacing: '0.08em', padding: '4px 10px', cursor: 'pointer',
          transition: 'all 0.15s',
        }}>Déconnexion</button>
      </header>

      <main style={{ maxWidth: '600px', margin: '0 auto', padding: '32px 16px' }}>

        {/* Format audio */}
        <Section title="Format audio">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            {FORMAT_OPTIONS.map(opt => (
              <button key={opt.value}
                onClick={() => setSettings(s => ({ ...s, AUDIO_FORMAT: opt.value }))}
                style={{
                  background: settings.AUDIO_FORMAT === opt.value ? 'var(--accent-dim)' : 'var(--s1)',
                  border: `1px solid ${settings.AUDIO_FORMAT === opt.value ? 'var(--accent)' : 'var(--border)'}`,
                  borderRadius: '6px', padding: '10px 12px', cursor: 'pointer',
                  textAlign: 'left', transition: 'all 0.15s',
                }}>
                <div style={{ fontSize: '13px', fontWeight: 600, color: settings.AUDIO_FORMAT === opt.value ? 'var(--accent)' : 'var(--text)', fontFamily: 'var(--font-mono)' }}>{opt.label}</div>
                <div style={{ fontSize: '10px', color: 'var(--dim)', marginTop: '2px' }}>{opt.desc}</div>
              </button>
            ))}
          </div>
        </Section>

        {/* Qualité */}
        <Section title="Qualité audio">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {QUALITY_OPTIONS.map(opt => (
              <button key={opt.value}
                onClick={() => setSettings(s => ({ ...s, AUDIO_QUALITY: opt.value }))}
                style={{
                  background: settings.AUDIO_QUALITY === opt.value ? 'var(--accent-dim)' : 'var(--s1)',
                  border: `1px solid ${settings.AUDIO_QUALITY === opt.value ? 'var(--accent)' : 'var(--border)'}`,
                  borderRadius: '6px', padding: '8px 12px', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  transition: 'all 0.15s',
                }}>
                <span style={{ fontSize: '12px', color: settings.AUDIO_QUALITY === opt.value ? 'var(--accent)' : 'var(--text)', fontFamily: 'var(--font-mono)' }}>{opt.label}</span>
                <span style={{ fontSize: '10px', color: 'var(--dim)' }}>{opt.desc}</span>
              </button>
            ))}
          </div>
          {settings.AUDIO_FORMAT === 'flac' && (
            <div style={{ marginTop: '8px', fontSize: '10px', color: 'var(--dim)', padding: '6px 10px', background: 'var(--s2)', borderRadius: '4px' }}>
              ℹ La qualité ne s&apos;applique pas au FLAC (toujours lossless)
            </div>
          )}
        </Section>

        {/* Cookies */}
        <Section title="Cookies YouTube">
          <div style={{
            background: 'var(--s1)',
            border: `1px solid ${cookiesExist ? 'rgba(0,201,167,0.3)' : 'rgba(255,107,107,0.3)'}`,
            borderRadius: '6px', padding: '12px 14px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px',
          }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 500, color: cookiesExist ? '#00c9a7' : '#ff6b6b' }}>
                {cookiesExist ? '✓ Cookies actifs' : '✗ Aucun cookie'}
              </div>
              <div style={{ fontSize: '10px', color: 'var(--dim)', marginTop: '2px' }}>
                {cookiesAge !== null
                  ? cookiesAge < 2 ? 'Mis à jour à l\'instant' : `Mis à jour il y a ${cookiesAge} min`
                  : 'Export automatique depuis Chromium'}
              </div>
            </div>
            <button onClick={refreshCookies} disabled={refreshing} style={{
              background: refreshing ? 'var(--accent-dim)' : 'var(--accent)',
              border: 'none', borderRadius: '4px', color: '#fff',
              fontSize: '10px', letterSpacing: '0.08em', textTransform: 'uppercase',
              padding: '6px 12px', cursor: refreshing ? 'wait' : 'pointer', flexShrink: 0,
            }}>
              {refreshing ? '···' : '↺ Rafraîchir'}
            </button>
          </div>
          <div style={{ marginTop: '6px', fontSize: '10px', color: 'var(--dim)' }}>
            Rafraîchissement automatique toutes les heures avant chaque téléchargement.
          </div>
        </Section>

        {/* yt-dlp */}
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

        {/* Erreur + Save */}
        {error && (
          <div style={{
            background: 'rgba(255,107,107,0.1)', border: '1px solid rgba(255,107,107,0.3)',
            borderRadius: '5px', padding: '8px 12px', color: '#ff6b6b',
            fontSize: '11px', marginBottom: '12px',
          }}>⚠ {error}</div>
        )}

        <button onClick={save} disabled={saving} style={{
          width: '100%',
          background: saved ? 'rgba(0,201,167,0.15)' : 'var(--accent)',
          border: `1px solid ${saved ? '#00c9a7' : 'transparent'}`,
          borderRadius: '6px', color: saved ? '#00c9a7' : '#fff',
          fontSize: '12px', letterSpacing: '0.08em', textTransform: 'uppercase',
          padding: '10px', cursor: saving ? 'wait' : 'pointer',
          transition: 'all 0.2s', fontFamily: 'var(--font-mono)',
        }}>
          {saving ? '···' : saved ? '✓ Sauvegardé' : 'Sauvegarder'}
        </button>
      </main>
    </div>
  );
}
