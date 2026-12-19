// Écran d'accueil : pseudo, créer ou rejoindre une partie.
import { useState } from 'react';
import { store, useApp } from '../store';
import { emit } from '../net';
import { Icon } from '../icons';

const isStandalone = () =>
  (typeof navigator !== 'undefined' && (navigator as Navigator & { standalone?: boolean }).standalone === true) ||
  (typeof matchMedia !== 'undefined' && matchMedia('(display-mode: standalone)').matches);

export function Home() {
  const name = useApp((s) => s.name);
  const connected = useApp((s) => s.connected);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const create = async () => {
    const pseudo = name.trim();
    if (!pseudo) {
      setErr('Choisis d\'abord un pseudo.');
      return;
    }
    setBusy(true);
    setErr('');
    const res = await emit<{ code: string }>('room:create', { name: pseudo });
    setBusy(false);
    if (!res.ok) setErr(res.error);
  };

  return (
    <div className="app">
      <div className="screen home">
        <div className="logo">
          <h1>Conquête</h1>
          <p>1939 · la stratégie entre amis</p>
        </div>

        <div className="home-actions">
          <div>
            <label className="label" htmlFor="pseudo">Ton pseudo</label>
            <input
              id="pseudo"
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
          </div>
          <div className="error">{err}</div>
          <button className="btn primary block" disabled={busy || !connected} onClick={create}>
            {busy ? 'Création…' : 'Créer une partie'}
          </button>
          <button className="btn block" onClick={() => store.set({ screen: 'join' })}>
            Rejoindre une partie
          </button>
          <div className="pair">
            <button className="btn small" onClick={() => store.set({ overlay: 'manual' })}>
              <span className="row" style={{ justifyContent: 'center' }}><Icon name="book" size={18} /> Manuel</span>
            </button>
            <button className="btn small" onClick={() => store.set({ overlay: 'settings' })}>
              <span className="row" style={{ justifyContent: 'center' }}><Icon name="settings" size={18} /> Réglages</span>
            </button>
          </div>
        </div>

        <div className="foot">
          {!isStandalone() && (
            <p className="install">
              Pour jouer en plein écran : bouton <b>Partager</b> de Safari, puis <b>Sur l'écran d'accueil</b>.
            </p>
          )}
          De 2 à 4 joueurs, chacun sur son téléphone. Gratuit, sans compte ni publicité.
        </div>
      </div>
    </div>
  );
}
