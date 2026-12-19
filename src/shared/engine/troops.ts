import type { Troops, UnitType } from '../types';
import { SHIP_CAPACITY, UNIT_VALUE } from '../constants';

export const UNIT_TYPES: UnitType[] = ['inf', 'tank', 'plane'];

export const zero = (): Troops => ({ inf: 0, tank: 0, plane: 0 });
export const troops = (inf = 0, tank = 0, plane = 0): Troops => ({ inf, tank, plane });
export const copy = (t: Troops): Troops => ({ inf: t.inf, tank: t.tank, plane: t.plane });
export const value = (t: Troops) => t.inf * UNIT_VALUE.inf + t.tank * UNIT_VALUE.tank + t.plane * UNIT_VALUE.plane;
export const pieces = (t: Troops) => t.inf + t.tank + t.plane;
export const isZero = (t: Troops) => pieces(t) === 0;
export const add = (a: Troops, b: Troops): Troops => ({ inf: a.inf + b.inf, tank: a.tank + b.tank, plane: a.plane + b.plane });
export const sub = (a: Troops, b: Troops): Troops => ({ inf: a.inf - b.inf, tank: a.tank - b.tank, plane: a.plane - b.plane });
export const minT = (a: Troops, b: Troops): Troops => ({
  inf: Math.min(a.inf, b.inf), tank: Math.min(a.tank, b.tank), plane: Math.min(a.plane, b.plane),
});
/** a ≤ b pour chaque type */
export const fitsIn = (a: Troops, b: Troops) => a.inf <= b.inf && a.tank <= b.tank && a.plane <= b.plane;
export const isValidTroops = (t: unknown): t is Troops => {
  if (!t || typeof t !== 'object') return false;
  const o = t as Record<string, unknown>;
  return UNIT_TYPES.every((k) => Number.isInteger(o[k]) && (o[k] as number) >= 0 && (o[k] as number) <= 100_000);
};
export const sanitize = (t: Partial<Troops> | undefined): Troops => ({
  inf: Math.max(0, Math.floor(Number(t?.inf) || 0)),
  tank: Math.max(0, Math.floor(Number(t?.tank) || 0)),
  plane: Math.max(0, Math.floor(Number(t?.plane) || 0)),
});

/**
 * Pertes du défenseur, en « rendant la monnaie » :
 * on retire d'abord l'infanterie, puis les chars, puis les avions jusqu'à couvrir
 * les pertes ; l'excédent de la dernière unité détruite est rendu avec les plus
 * grosses unités possibles (avions, puis chars, puis fantassins).
 */
export function applyLosses(t: Troops, loss: number): Troops {
  const total = value(t);
  if (loss <= 0) return copy(t);
  if (loss >= total) return zero();
  const r = copy(t);
  let removed = 0;
  for (const type of UNIT_TYPES) {
    const v = UNIT_VALUE[type];
    const need = Math.ceil((loss - removed) / v);
    const n = Math.min(r[type], Math.max(0, need));
    r[type] -= n;
    removed += n * v;
    if (removed >= loss) break;
  }
  let change = removed - loss;
  for (const type of ['plane', 'tank', 'inf'] as UnitType[]) {
    const n = Math.floor(change / UNIT_VALUE[type]);
    r[type] += n;
    change -= n * UNIT_VALUE[type];
  }
  return r;
}

/**
 * Nombre minimal de navires (15 unités chacun) pour transporter `load`.
 * Un navire ne peut contenir qu'un avion (10) ; les chars occupent des places de 5.
 */
export function shipsNeeded(load: Troops): number {
  if (isZero(load)) return 0;
  let n = Math.max(load.plane, Math.ceil(value(load) / SHIP_CAPACITY));
  while (load.tank > 3 * n - 2 * load.plane) n++;
  return n;
}

export function describeTroops(t: Troops): string {
  const parts: string[] = [];
  if (t.inf) parts.push(`${t.inf} fantassin${t.inf > 1 ? 's' : ''}`);
  if (t.tank) parts.push(`${t.tank} char${t.tank > 1 ? 's' : ''}`);
  if (t.plane) parts.push(`${t.plane} avion${t.plane > 1 ? 's' : ''}`);
  return parts.length ? parts.join(', ') : 'aucune troupe';
}
