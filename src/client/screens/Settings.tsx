// Réglages : musique, bruitages, capteurs de mouvement.
import { useState } from 'react';
import { store, useApp } from '../store';
import { sound } from '../audio';
import { Icon } from '../icons';
import { needsMotionPermission, requestMotion, useShake } from '../shake';

export function Settings() {
  const music = useApp((s) => s.music);
  const sfx = useApp((s) => s.sfx);
  const motion = useApp((s) => s.motion);
  const [testing, setTesting] = useState(false);
  const [shaken, setShaken] = useState(false);

  useShake(testing, () => {
    setShaken(true);
    setTesting(false);
    sound.play('dice');
  });

  const motionText = {
    granted: 'Autorisés : secoue le téléphone pour lancer les dés.',
    denied: 'Refusés : les dés se lancent avec un bouton. Pour changer, ferme puis rouvre Safari et réautorise.',
    unsupported: 'Non disponibles sur cet appareil : les dés se lancent avec un bouton.',
    unknown: needsMotionPermission() ? 'Pas encore autorisés.' : 'En attente du capteur…',
  }[motion];

  return (
    <div className="overlay-screen">
      <div className="screen">
        <div className="screen-head">
          <button className="icon-btn" onClick={() => store.set({ overlay: null })} aria-label="Fermer les réglages">
            <Icon name="close" />
          </button>
          <h2>Réglages</h2>
        </div>

        <label className="toggle-line">
          <span className="row"><Icon name="music" /> Musique</span>
          <input
            type="checkbox"
            className="switch"
            checked={music}
            onChange={(e) => {
              store.set({ music: e.target.checked });
              sound.syncMusic();
            }}
          />
        </label>
        <label className="toggle-line">
          <span className="row"><Icon name="sound" /> Bruitages</span>
          <input
            type="checkbox"
            className="switch"
            checked={sfx}
            onChange={(e) => {
              store.set({ sfx: e.target.checked });
              if (e.target.checked) setTimeout(() => sound.play('click'), 30);
            }}
          />
        </label>

        <div className="toggle-line" style={{ alignItems: 'flex-start', flexDirection: 'column', gap: 10 }}>
          <span className="row"><Icon name="phone" /> Capteurs de mouvement</span>
          <span className="small muted">{motionText}</span>
          <div className="row">
            {needsMotionPermission() && (
              <button className="btn small" onClick={() => void requestMotion()}>Autoriser</button>
            )}
            {motion === 'granted' && (
              <button
                className="btn small"
                onClick={() => {
                  setShaken(false);
                  setTesting(true);
                }}
              >
                {testing ? 'Secoue !' : 'Tester la secousse'}
              </button>
            )}
            {shaken && <span className="small" style={{ color: 'var(--ok)' }}>Secousse détectée ✓</span>}
          </div>
        </div>

        <div className="toggle-line">
          <span className="row"><Icon name="sound" /> Essai des sons</span>
          <div className="row">
            <button className="btn small" onClick={() => sound.play('bugle')}>Clairon</button>
            <button className="btn small" onClick={() => sound.play('shell')}>Obus</button>
          </div>
        </div>

        <div className="grow" />
        <p className="small muted center">Conquête · jeu entre amis, gratuit et sans publicité.</p>
      </div>
    </div>
  );
}
