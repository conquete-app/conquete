// Règles en lecture seule : utilisées par le serveur pour valider et par le
// client pour proposer uniquement des actions possibles.
import type { CombatMode, GameState, LeaderId, Ship, Troops } from '../types';
import { LEADERS, PLANE_CARRY } from '../constants';
import { TERR, isLandNeighbor, isStraitNeighbor, landNeighbors, straitNeighbors, TERRITORY_IDS } from '../map/graph';
import { add, isZero, minT, pieces, shipsNeeded, sub, value, zero, UNIT_TYPES } from './troops';

export const LOCKED = '*';

export const owns = (g: GameState, leader: LeaderId, id: string) => g.territories[id]?.owner === leader;

export function movedTotal(g: GameState, id: string): Troops {
  const m = g.territories[id]?.moved;
  if (!m) return zero();
  return Object.values(m).reduce((acc, t) => add(acc, t), zero());
}

/** Troupes qui n'ont pas encore bougé ce tour. */
export function freshTroops(g: GameState, id: string): Troops {
  const t = g.territories[id];
  if (!t) return zero();
  const f = sub(t.troops, movedTotal(g, id));
  return { inf: Math.max(0, f.inf), tank: Math.max(0, f.tank), plane: Math.max(0, f.plane) };
}

/** Troupes présentes sur `from` venues de `to` ce tour : elles peuvent y retourner. */
export function returnableTroops(g: GameState, from: string, to: string): Troops {
  const m = g.territories[from]?.moved?.[to];
  return m ? { ...m } : zero();
}

export function shipsAt(g: GameState, at: string, owner?: LeaderId): Ship[] {
  return g.ships.filter((s) => s.at === at && (owner === undefined || s.owner === owner));
}

/** Char : 1 ou 2 territoires par la terre, en ne traversant que ses propres territoires. */
export function tankCanReach(g: GameState, leader: LeaderId, from: string, to: string): boolean {
  if (!owns(g, leader, to)) return false;
  if (isLandNeighbor(from, to)) return true;
  return landNeighbors(from).some((x) => owns(g, leader, x) && isLandNeighbor(x, to));
}

/** Avion : n'importe où dans ses territoires reliés par la terre ou un détroit (jamais un océan). */
export function planeCanReach(g: GameState, leader: LeaderId, from: string, to: string): boolean {
  if (!owns(g, leader, to) || from === to) return false;
  const seen = new Set([from]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const n of [...landNeighbors(cur), ...straitNeighbors(cur)]) {
      if (seen.has(n) || !owns(g, leader, n)) continue;
      if (n === to) return true;
      seen.add(n);
      queue.push(n);
    }
  }
  return false;
}

export interface MoveSelection {
  inf: number;
  tank: number;
  plane: number;
  ships: number;
}

export interface MovePlan {
  from: string;
  to: string;
  units: Troops;
  returning: Troops;
  fresh: Troops;
  byShip: Troops;
  carriedByPlane: number;
  shipIds: string[];
  shipsNeeded: number;
}

export type Analysis<T> = { ok: true; plan: T } | { ok: false; error: string; needShips?: number };

/** Navires pouvant partir de `from` vers `to` (pas encore déplacés, ou revenant à leur origine). */
export function movableShips(g: GameState, leader: LeaderId, from: string, to: string): Ship[] {
  return shipsAt(g, from, leader)
    .filter((s) => s.movedFrom === null || s.movedFrom === to)
    .sort((a, b) => (a.movedFrom === to ? -1 : 0) - (b.movedFrom === to ? -1 : 0));
}

export function analyzeMove(g: GameState, leader: LeaderId, from: string, to: string, sel: MoveSelection): Analysis<MovePlan> {
  if (!TERR[from] || !TERR[to]) return { ok: false, error: 'Territoire inconnu.' };
  if (from === to) return { ok: false, error: 'Choisis une autre destination.' };
  if (!owns(g, leader, to)) return { ok: false, error: 'On ne se déplace que chez soi. Pour entrer ailleurs, il faut attaquer.' };
  const units: Troops = { inf: sel.inf, tank: sel.tank, plane: sel.plane };
  if (isZero(units) && sel.ships === 0) return { ok: false, error: 'Rien à déplacer.' };
  if (!isZero(units) && !owns(g, leader, from)) return { ok: false, error: "Ces troupes ne t'appartiennent pas." };

  const fresh = freshTroops(g, from);
  const back = returnableTroops(g, from, to);
  for (const k of UNIT_TYPES) {
    if (units[k] > fresh[k] + back[k]) {
      const names = { inf: 'fantassins', tank: 'chars', plane: 'avions' };
      const locked = g.territories[from].troops[k] - fresh[k] - back[k];
      return {
        ok: false,
        error: locked > 0
          ? `Pas assez de ${names[k]} disponibles : une troupe déjà déplacée ce tour ne peut que revenir à son point de départ.`
          : `Pas assez de ${names[k]}.`,
      };
    }
  }

  const ships = movableShips(g, leader, from, to);
  if (sel.ships > ships.length) return { ok: false, error: 'Pas assez de navires disponibles ici.' };

  const planesFly = planeCanReach(g, leader, from, to) ? units.plane : 0;
  const tanksLand = tankCanReach(g, leader, from, to) ? units.tank : 0;
  const infWalk = isLandNeighbor(from, to) ? units.inf : 0;
  const infPlane = Math.min(units.inf - infWalk, planesFly * PLANE_CARRY);
  const byShip: Troops = { inf: units.inf - infWalk - infPlane, tank: units.tank - tanksLand, plane: units.plane - planesFly };
  const need = shipsNeeded(byShip);
  if ((need > 0 || sel.ships > 0) && (!TERR[to].coastal || !TERR[from].coastal)) {
    return { ok: false, error: 'Cette destination ne peut pas être atteinte : il y a la mer et pas de port.' };
  }
  if (need > sel.ships) {
    if (ships.length >= need) return { ok: false, error: `Il faut ${need} navire${need > 1 ? 's' : ''} pour traverser la mer.`, needShips: need };
    if (ships.length === 0) {
      return { ok: false, error: 'Il y a de la mer : il faut un navire (ou un avion au-dessus d\'un détroit pour les fantassins).', needShips: need };
    }
    return { ok: false, error: `Il faudrait ${need} navires, tu n'en as que ${ships.length} ici.`, needShips: need };
  }
  const returning = minT(units, back);
  return {
    ok: true,
    plan: {
      from, to, units, returning, fresh: sub(units, returning), byShip,
      carriedByPlane: infPlane,
      shipIds: ships.slice(0, sel.ships).map((s) => s.id),
      shipsNeeded: need,
    },
  };
}

/** Destinations possibles d'un déplacement depuis `from`. */
export function moveDestinations(g: GameState, leader: LeaderId, from: string): Set<string> {
  const res = new Set<string>();
  const ownFrom = owns(g, leader, from);
  const fresh = ownFrom ? freshTroops(g, from) : zero();
  const hasShips = shipsAt(g, from, leader).some((s) => s.movedFrom === null);
  for (const to of TERRITORY_IDS) {
    if (to === from || !owns(g, leader, to)) continue;
    if (ownFrom) {
      const back = returnableTroops(g, from, to);
      if (!isZero(back)) { res.add(to); continue; }
      if (fresh.inf > 0 && isLandNeighbor(from, to)) { res.add(to); continue; }
      if (fresh.tank > 0 && tankCanReach(g, leader, from, to)) { res.add(to); continue; }
      if (fresh.plane > 0 && planeCanReach(g, leader, from, to)) { res.add(to); continue; }
    }
    if (TERR[to].coastal && TERR[from].coastal) {
      if (hasShips) { res.add(to); continue; }
      if (shipsAt(g, from, leader).some((s) => s.movedFrom === to)) res.add(to);
    }
  }
  return res;
}

export interface AttackSelection {
  inf: number;
  tank: number;
  plane: number;
  mode?: 'land' | 'air' | 'sea';
}

export interface AttackPlan {
  from: string;
  to: string;
  mode: Exclude<CombatMode, 'naval'>;
  engaged: Troops;
  value: number;
  shipIds: string[];
}

/** Modes d'attaque possibles de `from` vers `to` (indépendamment des troupes choisies). */
export function attackModes(g: GameState, leader: LeaderId, from: string, to: string): Array<'land' | 'air' | 'sea'> {
  const modes: Array<'land' | 'air' | 'sea'> = [];
  if (!owns(g, leader, from) || owns(g, leader, to) || !TERR[to]) return modes;
  if (isLandNeighbor(from, to)) modes.push('land');
  if (isStraitNeighbor(from, to) && g.territories[from].troops.plane > 0) modes.push('air');
  if (TERR[from].coastal && TERR[to].coastal && shipsAt(g, from, leader).some((s) => s.movedFrom !== LOCKED)) modes.push('sea');
  return modes;
}

export function analyzeAttack(g: GameState, leader: LeaderId, from: string, to: string, sel: AttackSelection): Analysis<AttackPlan> {
  if (!TERR[from] || !TERR[to]) return { ok: false, error: 'Territoire inconnu.' };
  if (!owns(g, leader, from)) return { ok: false, error: "On attaque depuis l'un de ses territoires." };
  if (owns(g, leader, to)) return { ok: false, error: 'Ce territoire est déjà à toi.' };
  const engaged: Troops = { inf: sel.inf, tank: sel.tank, plane: sel.plane };
  const here = g.territories[from].troops;
  if (pieces(engaged) < 1) return { ok: false, error: 'Engage au moins une troupe.' };
  for (const k of UNIT_TYPES) if (engaged[k] > here[k]) return { ok: false, error: 'Pas assez de troupes sur ce territoire.' };
  if (pieces(here) - pieces(engaged) < 1) return { ok: false, error: 'Au moins une troupe doit rester sur le territoire de départ.' };

  const modes = attackModes(g, leader, from, to);
  if (modes.length === 0) {
    return { ok: false, error: 'Cible hors de portée : elle doit être voisine, ou côtière avec un navire au large de ton territoire.' };
  }
  const airOk = engaged.plane >= 1 && engaged.tank === 0 && engaged.inf <= engaged.plane * PLANE_CARRY;
  const available = shipsAt(g, from, leader).filter((s) => s.movedFrom !== LOCKED);
  const need = shipsNeeded(engaged);
  let mode = sel.mode;
  if (mode && !modes.includes(mode)) return { ok: false, error: 'Ce mode d\'attaque est impossible ici.' };
  if (!mode) {
    if (modes.includes('land')) mode = 'land';
    else if (modes.includes('air') && airOk) mode = 'air';
    else if (modes.includes('sea')) mode = 'sea';
    else mode = modes[0];
  }
  if (mode === 'air' && !airOk) {
    return { ok: false, error: `Au-dessus d'un détroit : seulement des avions, chacun emmenant jusqu'à ${PLANE_CARRY} fantassins.` };
  }
  if (mode === 'sea' && need > available.length) {
    return { ok: false, error: `Il faut ${need} navires pour cette attaque, tu en as ${available.length} ici.`, needShips: need };
  }
  return {
    ok: true,
    plan: {
      from, to, mode, engaged, value: value(engaged),
      shipIds: mode === 'sea' ? available.slice(0, need).map((s) => s.id) : [],
    },
  };
}

/** Cibles d'attaque possibles depuis `from`, avec le meilleur mode. */
export function attackTargets(g: GameState, leader: LeaderId, from: string): Map<string, Array<'land' | 'air' | 'sea'>> {
  const res = new Map<string, Array<'land' | 'air' | 'sea'>>();
  if (!owns(g, leader, from) || pieces(g.territories[from].troops) < 2) return res;
  for (const to of TERRITORY_IDS) {
    const m = attackModes(g, leader, from, to);
    if (m.length) res.set(to, m);
  }
  return res;
}

export function analyzeNaval(g: GameState, leader: LeaderId, shipId: string, targetId: string): Analysis<{ ship: Ship; target: Ship }> {
  const ship = g.ships.find((s) => s.id === shipId);
  const target = g.ships.find((s) => s.id === targetId);
  if (!ship || ship.owner !== leader) return { ok: false, error: "Ce navire n'est pas à toi." };
  if (ship.movedFrom === LOCKED) return { ok: false, error: 'Ce navire a déjà combattu ce tour.' };
  if (!target || target.owner === leader) return { ok: false, error: 'Choisis un navire ennemi.' };
  return { ok: true, plan: { ship, target } };
}

// ---------- Argent ----------

export function territoriesOf(g: GameState, leader: LeaderId): string[] {
  return TERRITORY_IDS.filter((id) => g.territories[id].owner === leader);
}

/**
 * Joueurs qui doivent encore toucher « Continuer » après le verdict d'un combat avant que la partie ne reprenne :
 * attaquant et défenseur humains, encore en jeu et connectés. Les neutres ne comptent pas.
 */
export function resultWaiting(g: GameState): LeaderId[] {
  const c = g.combat;
  if (!c || c.stage !== 'result') return [];
  return [c.attacker, c.defender].filter((l): l is LeaderId => {
    if (!l) return false;
    const p = g.players[l];
    return !!p && p.status === 'active' && p.connected && !c.seen.includes(l);
  });
}

export function activeLeaders(g: GameState): LeaderId[] {
  return g.order.filter((l) => g.players[l]?.status === 'active');
}

export function currencyLabel(leader: LeaderId, amount: number): string {
  const info = LEADERS[leader];
  return `${amount.toLocaleString('fr-FR')} ${Math.abs(amount) >= 2 ? info.currencyPlural : info.currency}`;
}
