// Voiles plein écran : pause, élimination, fin de partie.
import { useEffect } from 'react';
import type { GameState, LeaderId } from '../../shared/types';
import { LEADERS } from '../../shared/constants';
import { territoriesOf, value } from '../../shared/engine';
import { act, leaveRoom } from '../net';
import { sound } from '../audio';
import { Emblem, Icon } from '../icons';
import { leaderName } from './hooks';

export function PauseOverlay({ g, onMenu }: { g: GameState; onMenu: () => void }) {
  const p = g.pause!;
  return (
    <div className="veil" role="dialog" aria-label="Pause">
      <Icon name="pause" size={44} />
      <h1>Pause</h1>
      <p>{p.auto ? 'Plus aucun joueur connecté : la partie attend.' : `Mise en pause par ${p.by || 'un joueur'}.`} Tous les chronos sont arrêtés.</p>
      <button className="btn primary" onClick={() => void act('resume')}>
        <span className="row"><Icon name="play" size={18} /> Reprendre</span>
      </button>
      <button className="btn ghost" onClick={onMenu}>Menu</button>
    </div>
  );
}

export function EliminatedOverlay({ g, me, onWatch }: { g: GameState; me: LeaderId; onWatch: () => void }) {
  const by = g.players[me]?.eliminatedBy;
  useEffect(() => {
    sound.play('defeat');
  }, []);
  return (
    <div className="veil" role="dialog" aria-label="Éliminé">
      <Emblem leader={me} size={64} style={{ filter: 'grayscale(1)' }} />
      <h1>Éliminé</h1>
      <p>
        {LEADERS[me].capitalName} est tombée.{by ? ` ${leaderName(by)} récupère tes territoires.` : ''} Tu peux regarder la suite de la partie.
      </p>
      <button className="btn primary" onClick={onWatch}>Regarder la suite</button>
      <button className="btn" onClick={() => void leaveRoom()}>Accueil</button>
    </div>
  );
}

export function EndScreen({ g, me }: { g: GameState; me: LeaderId | null }) {
  const winner = g.winner;
  const iWon = !!winner && winner === me;
  const isPlayer = !!me && !!g.players[me];
  useEffect(() => {
    sound.play(iWon || !isPlayer ? 'victory' : 'defeat');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const minutes = Math.max(1, Math.round(((g.endedAt ?? Date.now()) - g.startedAt) / 60000));
  const status = (l: LeaderId) => {
    const p = g.players[l]!;
    if (l === winner) return 'Vainqueur';
    if (p.status === 'eliminated') return p.eliminatedBy ? `Éliminé par ${leaderName(p.eliminatedBy)}` : 'Éliminé';
    if (p.status === 'surrendered') return 'Rendu';
    return '—';
  };
  const rows = [...g.order].sort((a, b) => (a === winner ? -1 : b === winner ? 1 : 0));
  return (
    <div className="end">
      <h1>{iWon ? 'Victoire' : isPlayer ? 'Défaite' : 'Fin de partie'}</h1>
      <div className="winner">
        {winner ? (
          <>
            <Emblem leader={winner} size={76} />
            <span className="n">{LEADERS[winner].leader}</span>
            <span className="muted">{g.players[winner]?.name} a conquis le monde.</span>
          </>
        ) : (
          <span className="muted">Aucun vainqueur.</span>
        )}
      </div>
      <table className="stats">
        <thead>
          <tr><th>Joueur</th><th className="num">Terr.</th><th className="num">Conq.</th><th className="num">Force</th></tr>
        </thead>
        <tbody>
          {rows.map((l) => {
            const terr = territoriesOf(g, l);
            const force = terr.reduce((acc, id) => acc + value(g.territories[id].troops), 0);
            return (
              <tr key={l}>
                <td>
                  <span className="row" style={{ gap: 6 }}>
                    <Emblem leader={l} size={20} />
                    <span>
                      <b>{LEADERS[l].leader}</b> <span className="muted">{g.players[l]?.name}</span>
                      <span className="small muted" style={{ display: 'block' }}>{status(l)}</span>
                    </span>
                  </span>
                </td>
                <td className="num">{terr.length}</td>
                <td className="num">{g.conquests[l] ?? 0}</td>
                <td className="num">{force}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="muted center small">
        {g.round} manche{g.round > 1 ? 's' : ''} · {minutes} minute{minutes > 1 ? 's' : ''}
      </p>
      <div className="grow" />
      <div className="col">
        <button className="btn primary block" onClick={() => void act('rematch')}>Revanche</button>
        <button className="btn block" onClick={() => void leaveRoom()}>Accueil</button>
      </div>
    </div>
  );
}
