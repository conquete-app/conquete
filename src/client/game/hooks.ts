// Petits outils partagés par les composants de la partie.
import { useEffect, useState } from 'react';
import type { GameState, LeaderId, Timer } from '../../shared/types';
import { LEADERS } from '../../shared/constants';
import { serverNow } from '../store';

/** Force un rendu régulier tant que `active` est vrai. */
export function useTick(active: boolean, ms = 250) {
  const [, set] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(id);
  }, [active, ms]);
}

/** Millisecondes restantes d'un chrono du serveur. */
export function timeLeft(t: Timer | null | undefined): number {
  if (!t) return 0;
  return Math.max(0, t.since === null ? t.ms : t.ms - (serverNow() - t.since));
}

export const leaderName = (l: LeaderId | null | undefined) => (l ? LEADERS[l].leader : 'Neutres');

/** Pseudo du joueur qui incarne ce dirigeant. */
export const playerName = (g: GameState, l: LeaderId | null | undefined) => (l ? g.players[l]?.name ?? '' : '');

export function plural(n: number, one: string, many: string) {
  return `${n.toLocaleString('fr-FR')} ${Math.abs(n) >= 2 ? many : one}`;
}
