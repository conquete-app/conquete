// Aiguillage des écrans : accueil, rejoindre, salon, partie ; manuel et réglages par-dessus.
import { useEffect, useState } from 'react';
import { useApp } from './store';
import { sound } from './audio';
import { Icon } from './icons';
import { Home } from './screens/Home';
import { Join } from './screens/Join';
import { Lobby } from './screens/Lobby';
import { Manual } from './screens/Manual';
import { Settings } from './screens/Settings';
import { GameScreen } from './game/GameScreen';

export function App() {
  const room = useApp((s) => s.room);
  const screen = useApp((s) => s.screen);
  const overlay = useApp((s) => s.overlay);

  let main;
  if (room?.phase === 'game' && room.game) main = <GameScreen />;
  else if (room) main = <Lobby />;
  else if (screen === 'join') main = <Join />;
  else main = <Home />;

  return (
    <>
      {main}
      {overlay === 'manual' && <Manual />}
      {overlay === 'settings' && <Settings />}
      <Flash />
      <ConnectionBanner />
      <div className="rotate-hint">
        <Icon name="phone" size={40} />
        Tourne ton téléphone en portrait
      </div>
    </>
  );
}

/** Message d'erreur bref (action refusée, salon introuvable…). */
function Flash() {
  const flash = useApp((s) => s.flash);
  const [shown, setShown] = useState<{ key: number; text: string } | null>(null);
  useEffect(() => {
    if (!flash) return;
    setShown(flash);
    sound.play('error');
    const t = setTimeout(() => setShown((cur) => (cur?.key === flash.key ? null : cur)), 2800);
    return () => clearTimeout(t);
  }, [flash]);
  if (!shown) return null;
  return (
    <div className="flash" key={shown.key} role="alert">
      {shown.text}
    </div>
  );
}

function ConnectionBanner() {
  const connected = useApp((s) => s.connected);
  const ever = useApp((s) => s.everConnected);
  const [late, setLate] = useState(false);
  // Au premier chargement, on laisse une seconde avant d'afficher un souci.
  useEffect(() => {
    const t = setTimeout(() => setLate(true), 1500);
    return () => clearTimeout(t);
  }, []);
  if (connected || (!ever && !late)) return null;
  return <div className="conn">{ever ? 'Connexion perdue… reconnexion en cours' : 'Connexion au serveur…'}</div>;
}
