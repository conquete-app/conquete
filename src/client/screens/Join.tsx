// Rejoindre une partie avec le code à 6 caractères.
import { useEffect, useRef, useState } from 'react';
import { CODE_ALPHABET, CODE_LENGTH } from '../../shared/constants';
import { store, useApp } from '../store';
import { emit } from '../net';
import { Icon } from '../icons';

const clean = (raw: string) =>
  raw
    .toUpperCase()
    .split('')
    .filter((ch) => CODE_ALPHABET.includes(ch))
    .join('')
    .slice(0, CODE_LENGTH);

export function Join() {
  const name = useApp((s) => s.name);
  const connected = useApp((s) => s.connected);
  const joinCode = useApp((s) => s.joinCode);
  const [code, setCode] = useState(() => clean(joinCode));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [focused, setFocused] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // On ne garde pas le code du lien une fois l'écran ouvert.
    if (joinCode) {
      store.set({ joinCode: '' });
      history.replaceState(null, '', location.pathname);
    }
  }, [joinCode]);

  const join = async (c = code) => {
    const pseudo = name.trim();
    if (!pseudo) {
      setErr('Choisis d\'abord un pseudo.');
      return;
    }
    if (c.length !== CODE_LENGTH) {
      setErr('Le code fait 6 caractères.');
      return;
    }
    setBusy(true);
    setErr('');
    const res = await emit('room:join', { code: c, name: pseudo });
    setBusy(false);
    if (!res.ok) setErr(res.error);
  };

  return (
    <div className="app">
      <div className="screen">
        <div className="screen-head">
          <button className="icon-btn" onClick={() => store.set({ screen: 'home' })} aria-label="Retour">
            <Icon name="back" />
          </button>
          <h2>Rejoindre</h2>
        </div>

        <label className="label">Code de la partie</label>
        <div className="code-wrap" onClick={() => input.current?.focus()}>
          <div className="code-boxes">
            {Array.from({ length: CODE_LENGTH }, (_, i) => (
              <div key={i} className={focused && i === Math.min(code.length, CODE_LENGTH - 1) ? 'cur' : ''}>
                {code[i] ?? ''}
              </div>
            ))}
          </div>
          <input
            ref={input}
            className="code-input"
            value={code}
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="one-time-code"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            aria-label="Code de la partie"
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => {
              const c = clean(e.target.value);
              setCode(c);
              setErr('');
              if (c.length === CODE_LENGTH && name.trim()) void join(c);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void join();
            }}
          />
        </div>
        <p className="small muted" style={{ margin: '4px 0 18px' }}>
          Demande le code au créateur de la partie (lettres et chiffres, sans O ni I).
        </p>

        <label className="label" htmlFor="pseudo-j">Ton pseudo</label>
        <input
          id="pseudo-j"
          className="field"
          value={name}
          maxLength={16}
          autoComplete="nickname"
          autoCapitalize="words"
          spellCheck={false}
          placeholder="ex. Camille"
          onChange={(e) => {
            store.set({ name: e.target.value });
            setErr('');
          }}
        />
        <p className="small muted" style={{ margin: '6px 0 0' }}>
          Partie déjà commencée ? Reprends ta place avec le même pseudo.
        </p>

        <div className="error" style={{ marginTop: 12 }}>{err}</div>
        <div className="grow" />
        <button className="btn primary block" disabled={busy || !connected || code.length !== CODE_LENGTH} onClick={() => join()}>
          {busy ? 'Connexion…' : 'Rejoindre'}
        </button>
      </div>
    </div>
  );
}
