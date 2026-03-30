'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

function LoginForm() {
  const [pin, setPin]         = useState(['', '', '', '', '', '']);
  const [error, setError]     = useState('');
  const [loading, setLoading] = useState(false);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const router = useRouter();
  const params = useSearchParams();
  const from   = params.get('from') || '/';

  useEffect(() => { inputs.current[0]?.focus(); }, []);

  const submit = async (fullPin: string) => {
    setLoading(true); setError('');
    try {
      const res = await fetch('/api/auth', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: fullPin }),
      });
      if (res.ok) {
        router.push(from);
        router.refresh();
      } else {
        setError('PIN incorrect');
        setPin(['', '', '', '', '', '']);
        setTimeout(() => inputs.current[0]?.focus(), 50);
      }
    } catch { setError('Erreur réseau'); }
    finally { setLoading(false); }
  };

  const handleChange = (i: number, val: string) => {
    // Garder uniquement les chiffres
    const digit = val.replace(/\D/g, '').slice(-1);
    const next = [...pin];
    next[i] = digit;
    setPin(next);
    setError('');

    if (digit && i < 5) {
      setTimeout(() => inputs.current[i + 1]?.focus(), 10);
    }

    // Auto-submit quand les 6 cases sont remplies
    if (next.every(d => d !== '')) {
      submit(next.join(''));
    }
  };

  const handleKeyDown = (i: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace') {
      if (!pin[i] && i > 0) {
        const next = [...pin];
        next[i - 1] = '';
        setPin(next);
        setTimeout(() => inputs.current[i - 1]?.focus(), 10);
      }
    }
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg)',
      backgroundImage: 'radial-gradient(ellipse at 30% 20%, rgba(110,86,207,0.08) 0%, transparent 60%), radial-gradient(ellipse at 70% 80%, rgba(0,201,167,0.05) 0%, transparent 60%)',
      fontFamily: 'var(--font-mono)',
    }}>
      <div style={{ textAlign: 'center', animation: 'fade-in 0.3s ease' }}>
        <div style={{ fontFamily: 'var(--font-serif)', fontStyle: 'italic', fontSize: '36px', color: 'var(--accent)', marginBottom: '4px' }}>
          MusicDL
        </div>
        <div style={{ fontSize: '10px', color: 'var(--dim)', letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: '40px' }}>
          Jellyfin Library Builder
        </div>

        <div style={{ marginBottom: '24px' }}>
          <div style={{ fontSize: '11px', color: 'var(--dim)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '16px' }}>
            Entrez votre PIN
          </div>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
            {pin.map((digit, i) => (
              <input
                key={i}
                ref={el => { inputs.current[i] = el; }}
                type="tel"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={1}
                value={digit}
                onChange={e => handleChange(i, e.target.value)}
                onKeyDown={e => handleKeyDown(i, e)}
                disabled={loading}
                autoComplete="off"
                style={{
                  width: '44px', height: '52px',
                  background: digit ? 'var(--accent-dim)' : 'var(--s1)',
                  border: `1px solid ${error ? 'rgba(255,107,107,0.5)' : digit ? 'var(--accent)' : 'var(--border2)'}`,
                  borderRadius: '6px', textAlign: 'center',
                  fontSize: '20px', color: 'var(--text)',
                  fontFamily: 'var(--font-mono)',
                  outline: 'none', transition: 'all 0.15s',
                  opacity: loading ? 0.6 : 1,
                  cursor: loading ? 'wait' : 'text',
                }}
                onFocus={e => (e.target.style.borderColor = error ? 'rgba(255,107,107,0.8)' : 'var(--accent)')}
                onBlur={e => (e.target.style.borderColor = error ? 'rgba(255,107,107,0.5)' : digit ? 'var(--accent)' : 'var(--border2)')}
              />
            ))}
          </div>
        </div>

        {error && (
          <div style={{ color: '#ff6b6b', fontSize: '11px', marginBottom: '12px', animation: 'shake 0.3s ease' }}>
            {error}
          </div>
        )}

        {loading && (
          <div style={{ color: 'var(--dim)', fontSize: '11px' }}>Vérification...</div>
        )}
      </div>

      <style>{`
        @keyframes fade-in { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
        @keyframes shake { 0%,100%{transform:translateX(0)} 25%{transform:translateX(-6px)} 75%{transform:translateX(6px)} }
        input[type="tel"] { -webkit-text-security: disc; }
      `}</style>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
