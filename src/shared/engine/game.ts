// Moteur de jeu. Le serveur appelle ces fonctions : il est seul à modifier l'état.
// Chaque action vérifie qu'elle est permise et lève une GameError sinon.
import type {
  BuyType, CombatState, Dice, GameState, LeaderId, PlayerState, Reserve, TerritoryState, Troops,
} from '../types';
import {
  DISCONNECT_GRACE_MS, INCOME_CAPITAL, INCOME_TERRITORY, LEADERS, MAX_PLAYERS, MIN_PLAYERS, NEUTRAL_CAPITAL_INF,
  NEUTRAL_INF, PLACEMENT_MS, PLANE_CARRY, PRICES, RESULT_MS, ROBOT_MAX_MS, ROBOT_MIN_MS, SHAKE_MS, START_CAPITAL_INF,
  START_MONEY, START_OTHER_INF, TURN_MS, UNIT_NAMES,
} from '../constants';
import { TERR, TERRITORY_IDS, capitalize, isPluralName, ofName, theName } from '../map/graph';
import { add, applyLosses, copy, describeTroops, isZero, minT, pieces, sanitize, troops, value, zero, UNIT_TYPES } from './troops';
import { expired, freeze, newTimer, remaining, run } from './timer';
import { LOCKED, activeLeaders, analyzeAttack, analyzeMove, analyzeNaval, resultWaiting, type AttackSelection, type MoveSelection } from './rules';

export class GameError extends Error {}

export interface Ctx {
  now: number;
  rng: () => number;
}

export interface NewPlayer {
  leader: LeaderId;
  memberId: string;
  name: string;
  connected?: boolean;
}

const leaderName = (l: LeaderId) => LEADERS[l].leader;

function log(g: GameState, now: number, text: string, kind?: GameState['log'][number]['kind'], who?: LeaderId[]) {
  g.log.push({ id: ++g.seq.log, t: now, text, kind, who });
  if (g.log.length > 60) g.log.splice(0, g.log.length - 60);
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const emptyReserve = (): Reserve => ({ inf: 0, tank: 0, plane: 0, ship: 0 });
const rollDice = (rng: () => number): Dice => [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)];

// ---------- Création ----------

export function createGame(players: NewPlayer[], ctx: Ctx, opts: { order?: LeaderId[] } = {}): GameState {
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) throw new GameError('Il faut de 2 à 4 joueurs.');
  const leaders = new Set(players.map((p) => p.leader));
  if (leaders.size !== players.length) throw new GameError('Chaque joueur doit avoir un dirigeant différent.');

  const territories: Record<string, TerritoryState> = {};
  for (const id of TERRITORY_IDS) {
    territories[id] = { owner: null, troops: troops(TERR[id].capital ? NEUTRAL_CAPITAL_INF : NEUTRAL_INF) };
  }
  const ps: Partial<Record<LeaderId, PlayerState>> = {};
  for (const p of players) {
    const info = LEADERS[p.leader];
    for (const id of info.start) {
      territories[id] = { owner: p.leader, troops: troops(id === info.capital ? START_CAPITAL_INF : START_OTHER_INF) };
    }
    ps[p.leader] = {
      leader: p.leader, memberId: p.memberId, name: p.name, money: START_MONEY, reserve: emptyReserve(),
      status: 'active', connected: p.connected ?? true, eliminatedBy: null,
    };
  }
  const g: GameState = {
    phase: 'turn', round: 1, order: opts.order ?? shuffle(players.map((p) => p.leader), ctx.rng), current: null,
    players: ps, territories, ships: [], turn: null, placement: null, combat: null, pause: null, winner: null,
    log: [], startedAt: ctx.now, endedAt: null, conquests: {}, seq: { ship: 0, log: 0, combat: 0 },
  };
  log(g, ctx.now, `La partie commence. Ordre de jeu : ${g.order.map(leaderName).join(', ')}.`, 'round');
  nextTurn(g, ctx);
  syncTimers(g, ctx.now);
  return g;
}

// ---------- Chronos ----------

/** Met chaque chrono en marche ou à l'arrêt selon l'état de la partie. */
export function syncTimers(g: GameState, now: number) {
  const c = g.combat;
  const all = [g.turn?.timer, g.turn?.grace, g.placement?.timer, c?.timer, c?.robot];
  if (g.pause || g.phase === 'over') {
    for (const t of all) if (t) freeze(t, now);
    return;
  }
  if (g.turn) {
    if (c && c.stage !== 'advance') freeze(g.turn.timer, now);
    else run(g.turn.timer, now);
    if (g.turn.grace) run(g.turn.grace, now);
  }
  if (g.placement) run(g.placement.timer, now);
  if (c) {
    if (c.stage === 'advance') freeze(c.timer, now);
    else run(c.timer, now);
    if (c.robot) run(c.robot, now);
  }
}

/** Millisecondes avant le prochain événement chronométré (null si aucun). */
export function nextDeadline(g: GameState, now: number): number | null {
  if (g.pause || g.phase === 'over') return null;
  const c = g.combat;
  const ts = [g.turn?.timer, g.turn?.grace, g.placement?.timer, c?.timer, c?.robot];
  let best: number | null = null;
  for (const t of ts) {
    if (!t || t.since === null) continue;
    const r = Math.max(0, remaining(t, now));
    if (best === null || r < best) best = r;
  }
  return best;
}

// ---------- Tours et manches ----------

function clearMoved(g: GameState) {
  for (const id of TERRITORY_IDS) delete g.territories[id].moved;
  for (const s of g.ships) s.movedFrom = null;
}

function startTurn(g: GameState, leader: LeaderId, ctx: Ctx) {
  clearMoved(g);
  g.phase = 'turn';
  g.current = leader;
  g.turn = { leader, timer: newTimer(TURN_MS, ctx.now), attackUsed: false, grace: null };
  if (!g.players[leader]!.connected) g.turn.grace = newTimer(DISCONNECT_GRACE_MS, ctx.now);
  log(g, ctx.now, `Tour de ${leaderName(leader)}.`, 'turn', [leader]);
}

function nextTurn(g: GameState, ctx: Ctx) {
  const anyone = activeLeaders(g).some((l) => g.players[l]!.connected);
  const startIdx = g.current ? g.order.indexOf(g.current) + 1 : 0;
  for (let i = startIdx; i < g.order.length; i++) {
    const l = g.order[i];
    const p = g.players[l]!;
    if (p.status !== 'active') continue;
    if (p.connected || !anyone) {
      startTurn(g, l, ctx);
      if (!anyone) autoPause(g, ctx);
      return;
    }
    log(g, ctx.now, `${leaderName(l)} est absent : son tour est passé.`, 'info', [l]);
  }
  startPlacement(g, ctx);
  if (!anyone) autoPause(g, ctx);
}

function endTurn(g: GameState, ctx: Ctx) {
  clearMoved(g);
  g.turn = null;
  if (g.phase !== 'turn') return;
  nextTurn(g, ctx);
}

function startPlacement(g: GameState, ctx: Ctx) {
  clearMoved(g);
  g.phase = 'placement';
  g.current = null;
  g.turn = null;
  for (const l of activeLeaders(g)) g.players[l]!.money += incomeOf(g, l);
  g.placement = { timer: newTimer(PLACEMENT_MS, ctx.now), ready: [] };
  log(g, ctx.now, `Fin de la manche ${g.round} : revenus versés. Placement des renforts.`, 'round');
}

function checkPlacementDone(g: GameState, ctx: Ctx) {
  if (g.phase !== 'placement' || !g.placement) return;
  const connected = activeLeaders(g).filter((l) => g.players[l]!.connected);
  if (connected.length === 0) return;
  if (connected.every((l) => g.placement!.ready.includes(l))) endPlacement(g, ctx);
}

function endPlacement(g: GameState, ctx: Ctx) {
  g.placement = null;
  g.round += 1;
  g.current = null;
  g.phase = 'turn';
  log(g, ctx.now, `Manche ${g.round}.`, 'round');
  nextTurn(g, ctx);
}

function autoPause(g: GameState, ctx: Ctx) {
  if (!g.pause) g.pause = { by: '', at: ctx.now, auto: true };
}

export function incomeOf(g: GameState, leader: LeaderId): number {
  let sum = 0;
  for (const id of TERRITORY_IDS) {
    if (g.territories[id].owner === leader) sum += TERR[id].capital ? INCOME_CAPITAL : INCOME_TERRITORY;
  }
  return sum;
}

// ---------- Vérifications communes ----------

function activePlayer(g: GameState, leader: LeaderId): PlayerState {
  const p = g.players[leader];
  if (!p) throw new GameError("Tu ne participes pas à cette partie.");
  if (p.status !== 'active') throw new GameError('Tu ne joues plus dans cette partie.');
  if (g.phase === 'over') throw new GameError('La partie est terminée.');
  return p;
}

function assertNotPaused(g: GameState) {
  if (g.pause) throw new GameError('La partie est en pause.');
}

function assertMyTurn(g: GameState, leader: LeaderId) {
  activePlayer(g, leader);
  assertNotPaused(g);
  if (g.phase !== 'turn' || g.current !== leader || !g.turn) throw new GameError("Ce n'est pas ton tour.");
}

function assertFreeHands(g: GameState) {
  if (g.combat) throw new GameError("Termine d'abord le combat en cours.");
}

// ---------- Troupes ----------

function cleanMoved(t: TerritoryState) {
  if (!t.moved) return;
  for (const k of Object.keys(t.moved)) if (isZero(t.moved[k])) delete t.moved[k];
  if (Object.keys(t.moved).length === 0) delete t.moved;
}

/** Retire des troupes en prenant d'abord celles déjà déplacées (les autres gardent leur liberté). */
function takeTroops(g: GameState, id: string, t: Troops) {
  const terr = g.territories[id];
  for (const k of UNIT_TYPES) {
    let left = t[k];
    if (terr.moved) {
      for (const o of Object.keys(terr.moved)) {
        const take = Math.min(terr.moved[o][k], left);
        terr.moved[o][k] -= take;
        left -= take;
      }
    }
    terr.troops[k] = Math.max(0, terr.troops[k] - t[k]);
  }
  cleanMoved(terr);
}

function addMoved(terr: TerritoryState, origin: string, t: Troops) {
  if (isZero(t)) return;
  terr.moved ??= {};
  terr.moved[origin] = add(terr.moved[origin] ?? zero(), t);
}

function putLocked(g: GameState, id: string, t: Troops) {
  const terr = g.territories[id];
  terr.troops = add(terr.troops, t);
  addMoved(terr, LOCKED, t);
}

// ---------- Achats et placement ----------

export function buy(g: GameState, leader: LeaderId, order: Partial<Reserve>, ctx: Ctx) {
  const p = activePlayer(g, leader);
  const o = { ...sanitize(order), ship: Math.max(0, Math.floor(Number(order.ship) || 0)) };
  const count = o.inf + o.tank + o.plane + o.ship;
  if (count < 1) throw new GameError('Choisis au moins une troupe.');
  const cost = o.inf * PRICES.inf + o.tank * PRICES.tank + o.plane * PRICES.plane + o.ship * PRICES.ship;
  if (cost > p.money) throw new GameError("Pas assez d'argent.");
  p.money -= cost;
  p.reserve.inf += o.inf;
  p.reserve.tank += o.tank;
  p.reserve.plane += o.plane;
  p.reserve.ship += o.ship;
  syncTimers(g, ctx.now);
}

export function place(g: GameState, leader: LeaderId, type: BuyType, to: string, count: number, ctx: Ctx) {
  const p = activePlayer(g, leader);
  assertNotPaused(g);
  if (g.phase !== 'placement') throw new GameError('Les renforts se posent pendant la phase de placement.');
  const n = Math.floor(Number(count));
  if (!['inf', 'tank', 'plane', 'ship'].includes(type)) throw new GameError('Type de troupe inconnu.');
  if (!(n >= 1)) throw new GameError('Nombre invalide.');
  if (n > p.reserve[type]) throw new GameError(`Pas assez de ${UNIT_NAMES[type].many} en réserve.`);
  const terr = g.territories[to];
  if (!terr || terr.owner !== leader) throw new GameError('Pose tes renforts sur un de tes territoires.');
  if (type === 'ship') {
    if (!TERR[to].coastal) throw new GameError('Un navire se place au large d\'un territoire côtier.');
    for (let i = 0; i < n; i++) g.ships.push({ id: `s${++g.seq.ship}`, owner: leader, at: to, movedFrom: null });
  } else {
    terr.troops[type] += n;
  }
  p.reserve[type] -= n;
  syncTimers(g, ctx.now);
}

export function ready(g: GameState, leader: LeaderId, ctx: Ctx) {
  activePlayer(g, leader);
  assertNotPaused(g);
  if (g.phase !== 'placement' || !g.placement) throw new GameError("Ce n'est pas la phase de placement.");
  if (!g.placement.ready.includes(leader)) g.placement.ready.push(leader);
  checkPlacementDone(g, ctx);
  syncTimers(g, ctx.now);
}

// ---------- Déplacements ----------

export function move(g: GameState, leader: LeaderId, from: string, to: string, sel: Partial<MoveSelection>, ctx: Ctx) {
  assertMyTurn(g, leader);
  assertFreeHands(g);
  const s: MoveSelection = { ...sanitize(sel), ships: Math.max(0, Math.floor(Number(sel.ships) || 0)) };
  const a = analyzeMove(g, leader, from, to, s);
  if (!a.ok) throw new GameError(a.error);
  const { units, returning, fresh, shipIds } = a.plan;
  const src = g.territories[from];
  const dst = g.territories[to];
  if (!isZero(units)) {
    // Les troupes qui reviennent quittent le groupe « venu de `to` ».
    if (src.moved?.[to]) {
      src.moved[to] = { inf: src.moved[to].inf - returning.inf, tank: src.moved[to].tank - returning.tank, plane: src.moved[to].plane - returning.plane };
    }
    src.troops = { inf: src.troops.inf - units.inf, tank: src.troops.tank - units.tank, plane: src.troops.plane - units.plane };
    cleanMoved(src);
    dst.troops = add(dst.troops, units);
    addMoved(dst, from, fresh);
  }
  for (const id of shipIds) {
    const ship = g.ships.find((x) => x.id === id)!;
    ship.movedFrom = ship.movedFrom === to ? null : from;
    ship.at = to;
  }
  syncTimers(g, ctx.now);
}

// ---------- Combats ----------

function baseCombat(g: GameState, ctx: Ctx, c: Omit<CombatState, 'id' | 'stage' | 'timer' | 'robot' | 'dice' | 'seen' | 'winner' | 'conquered' | 'defenderAfter' | 'eliminated' | 'advanced'>): CombatState {
  return {
    ...c,
    id: ++g.seq.combat,
    stage: 'shake',
    timer: newTimer(SHAKE_MS, ctx.now),
    robot: c.defender === null ? newTimer(ROBOT_MIN_MS + Math.floor(ctx.rng() * (ROBOT_MAX_MS - ROBOT_MIN_MS)), ctx.now) : null,
    dice: { attacker: null, defender: null },
    seen: [],
    winner: null,
    conquered: false,
    defenderAfter: null,
    eliminated: null,
    advanced: null,
  };
}

export function attack(g: GameState, leader: LeaderId, from: string, to: string, sel: Partial<AttackSelection>, ctx: Ctx) {
  assertMyTurn(g, leader);
  assertFreeHands(g);
  if (g.turn!.attackUsed) throw new GameError('Une seule attaque par tour.');
  const mode = sel.mode && ['land', 'air', 'sea'].includes(sel.mode) ? sel.mode : undefined;
  const a = analyzeAttack(g, leader, from, to, { ...sanitize(sel), mode });
  if (!a.ok) throw new GameError(a.error);
  const target = g.territories[to];
  g.combat = baseCombat(g, ctx, {
    attacker: leader,
    defender: target.owner,
    mode: a.plan.mode,
    from, to,
    engaged: copy(a.plan.engaged),
    engagedValue: a.plan.value,
    ships: a.plan.shipIds,
    targetShip: null,
    defenderTroops: copy(target.troops),
    defenderValue: value(target.troops),
  });
  const how = a.plan.mode === 'sea' ? ' par la mer' : a.plan.mode === 'air' ? ' par les airs' : '';
  log(g, ctx.now, `${leaderName(leader)} attaque ${theName(to)}${how} avec ${a.plan.value} unité${a.plan.value > 1 ? 's' : ''}.`, 'combat', target.owner ? [leader, target.owner] : [leader]);
  syncTimers(g, ctx.now);
}

export function navalAttack(g: GameState, leader: LeaderId, shipId: string, targetShipId: string, ctx: Ctx) {
  assertMyTurn(g, leader);
  assertFreeHands(g);
  if (g.turn!.attackUsed) throw new GameError('Une seule attaque par tour.');
  const a = analyzeNaval(g, leader, shipId, targetShipId);
  if (!a.ok) throw new GameError(a.error);
  const { ship, target } = a.plan;
  g.combat = baseCombat(g, ctx, {
    attacker: leader,
    defender: target.owner,
    mode: 'naval',
    from: ship.at,
    to: target.at,
    engaged: zero(),
    engagedValue: 0,
    ships: [ship.id],
    targetShip: target.id,
    defenderTroops: zero(),
    defenderValue: 0,
  });
  log(g, ctx.now, `Bataille navale : ${leaderName(leader)} attaque un navire de ${leaderName(target.owner)} au large ${ofName(target.at)}.`, 'combat', [leader, target.owner]);
  syncTimers(g, ctx.now);
}

export function shake(g: GameState, leader: LeaderId, ctx: Ctx) {
  assertNotPaused(g);
  const c = g.combat;
  if (!c || c.stage !== 'shake') throw new GameError('Aucun lancer de dés en attente.');
  if (leader === c.attacker) {
    if (c.dice.attacker) throw new GameError('Tes dés sont déjà lancés.');
    c.dice.attacker = rollDice(ctx.rng);
  } else if (leader === c.defender) {
    if (c.dice.defender) throw new GameError('Tes dés sont déjà lancés.');
    c.dice.defender = rollDice(ctx.rng);
  } else {
    throw new GameError('Tu ne participes pas à ce combat.');
  }
  if (c.dice.attacker && c.dice.defender) resolve(g, ctx);
  syncTimers(g, ctx.now);
}

function eliminate(g: GameState, loser: LeaderId, winner: LeaderId, ctx: Ctx) {
  const p = g.players[loser]!;
  p.status = 'eliminated';
  p.eliminatedBy = winner;
  p.money = 0;
  p.reserve = emptyReserve();
  for (const id of TERRITORY_IDS) {
    const t = g.territories[id];
    if (t.owner === loser) {
      t.owner = winner;
      t.troops = zero();
      delete t.moved;
    }
  }
  g.ships = g.ships.filter((s) => s.owner !== loser);
  if (g.placement) g.placement.ready = g.placement.ready.filter((l) => l !== loser);
  log(g, ctx.now, `${LEADERS[loser].capitalName} est tombée : ${leaderName(loser)} est éliminé par ${leaderName(winner)}, qui récupère ses territoires, vides.`, 'elimination', [loser, winner]);
}

function checkVictory(g: GameState) {
  const alive = activeLeaders(g);
  if (alive.length <= 1 && !g.winner) g.winner = alive[0] ?? null;
  return alive.length <= 1;
}

function finishGame(g: GameState, ctx: Ctx) {
  g.phase = 'over';
  g.turn = null;
  g.combat = null;
  g.placement = null;
  g.current = null;
  g.pause = null;
  g.endedAt = ctx.now;
  clearMoved(g);
  if (g.winner) log(g, ctx.now, `${leaderName(g.winner)} a conquis le monde !`, 'elimination', [g.winner]);
  else log(g, ctx.now, 'La partie est terminée.', 'info');
}

function resolve(g: GameState, ctx: Ctx) {
  const c = g.combat!;
  const a = c.dice.attacker!, d = c.dice.defender!;
  const att = a[0] + a[1], def = d[0] + d[1];
  c.winner = att > def ? 'attacker' : 'defender';
  c.robot = null;
  const A = leaderName(c.attacker);
  const D = c.defender ? leaderName(c.defender) : 'les neutres';
  if (c.mode === 'naval') {
    const sunk = c.winner === 'attacker' ? c.targetShip : c.ships[0];
    g.ships = g.ships.filter((s) => s.id !== sunk);
    const ship = g.ships.find((s) => s.id === c.ships[0]);
    if (ship && c.winner === 'attacker') ship.movedFrom = LOCKED;
    log(g, ctx.now, c.winner === 'attacker' ? `${A} coule un navire de ${D}.` : `Le navire de ${A} est coulé par ${D}.`, 'combat', c.defender ? [c.attacker, c.defender] : [c.attacker]);
  } else if (c.winner === 'attacker') {
    const target = g.territories[c.to];
    target.troops = applyLosses(target.troops, c.engagedValue);
    c.defenderAfter = copy(target.troops);
    if (isZero(target.troops)) {
      const prev = target.owner;
      c.conquered = true;
      target.owner = c.attacker;
      delete target.moved;
      g.conquests[c.attacker] = (g.conquests[c.attacker] ?? 0) + 1;
      if (c.mode === 'sea') {
        takeTroops(g, c.from, c.engaged);
        putLocked(g, c.to, c.engaged);
        c.advanced = copy(c.engaged);
        for (const s of g.ships) if (c.ships.includes(s.id)) { s.at = c.to; s.movedFrom = LOCKED; }
      }
      log(g, ctx.now, `${A} conquiert ${theName(c.to)}.`, 'conquest', prev ? [c.attacker, prev] : [c.attacker]);
      if (prev && LEADERS[prev].capital === c.to) {
        c.eliminated = prev;
        eliminate(g, prev, c.attacker, ctx);
      }
    } else {
      log(g, ctx.now, `${A} l'emporte sur ${theName(c.to)}, qui ${isPluralName(c.to) ? 'perdent' : 'perd'} ${c.engagedValue} unité${c.engagedValue > 1 ? 's' : ''}.`, 'combat', c.defender ? [c.attacker, c.defender] : [c.attacker]);
    }
  } else {
    takeTroops(g, c.from, c.engaged);
    if (c.mode === 'sea') g.ships = g.ships.filter((s) => !c.ships.includes(s.id));
    const sunk = c.mode === 'sea' ? ` Ses navires coulent.` : '';
    log(g, ctx.now, `${capitalize(theName(c.to))} ${isPluralName(c.to) ? 'repoussent' : 'repousse'} ${A}, qui perd ${c.engagedValue} unité${c.engagedValue > 1 ? 's' : ''}.${sunk}`, 'combat', c.defender ? [c.attacker, c.defender] : [c.attacker]);
  }
  checkVictory(g);
  c.stage = 'result';
  c.timer = newTimer(RESULT_MS, ctx.now);
  c.seen = [];
}

/**
 * « Continuer » après le verdict : chaque joueur du combat peut passer le résultat sans attendre les 5 secondes.
 * La partie reprend dès que tous ceux qui sont attendus (voir resultWaiting) l'ont fait.
 */
export function continueCombat(g: GameState, leader: LeaderId, ctx: Ctx) {
  assertNotPaused(g);
  const c = g.combat;
  if (!c || c.stage !== 'result') throw new GameError('Aucun résultat de combat en attente.');
  if (leader !== c.attacker && leader !== c.defender) throw new GameError('Tu ne participes pas à ce combat.');
  if (!c.seen.includes(leader)) c.seen.push(leader);
  if (resultWaiting(g).length === 0) finishResult(g, ctx);
  syncTimers(g, ctx.now);
}

/** Troupes qui avancent par défaut : celles qui ont combattu, en laissant au moins une troupe. */
export function defaultAdvance(g: GameState, c: CombatState): Troops {
  const here = g.territories[c.from].troops;
  const adv = minT(c.engaged, here);
  while (pieces(here) - pieces(adv) < 1 && pieces(adv) > 0) {
    if (adv.inf > 0) adv.inf--;
    else if (adv.tank > 0) adv.tank--;
    else adv.plane--;
  }
  if (c.mode === 'air') {
    adv.tank = 0;
    adv.inf = Math.min(adv.inf, adv.plane * PLANE_CARRY);
  }
  return adv;
}

function doAdvance(g: GameState, c: CombatState, t: Troops) {
  takeTroops(g, c.from, t);
  putLocked(g, c.to, t);
  c.advanced = copy(t);
}

export function validateAdvance(g: GameState, c: CombatState, t: Troops): string | null {
  const here = g.territories[c.from].troops;
  if (pieces(t) < 1) return 'Fais avancer au moins une troupe.';
  for (const k of UNIT_TYPES) if (t[k] > here[k]) return 'Pas assez de troupes.';
  if (pieces(here) - pieces(t) < 1) return 'Au moins une troupe doit rester derrière.';
  if (c.mode === 'air') {
    if (t.tank > 0) return 'Les chars ne traversent pas le détroit.';
    if (t.plane < 1) return 'Au-dessus du détroit, il faut au moins un avion.';
    if (t.inf > t.plane * PLANE_CARRY) return `Chaque avion emmène au plus ${PLANE_CARRY} fantassins.`;
  }
  return null;
}

export function advance(g: GameState, leader: LeaderId, sel: Partial<Troops>, ctx: Ctx) {
  assertNotPaused(g);
  const c = g.combat;
  if (!c || c.stage !== 'advance' || c.attacker !== leader) throw new GameError('Aucune avancée en attente.');
  const t = sanitize(sel);
  const err = validateAdvance(g, c, t);
  if (err) throw new GameError(err);
  doAdvance(g, c, t);
  endCombat(g, ctx);
  syncTimers(g, ctx.now);
}

function finishResult(g: GameState, ctx: Ctx) {
  const c = g.combat!;
  if (c.conquered && (c.mode === 'land' || c.mode === 'air') && !c.advanced) {
    if (g.winner) {
      doAdvance(g, c, defaultAdvance(g, c));
      endCombat(g, ctx);
      return;
    }
    c.stage = 'advance';
    return;
  }
  endCombat(g, ctx);
}

function endCombat(g: GameState, ctx: Ctx) {
  g.combat = null;
  if (g.turn) g.turn.attackUsed = true;
  if (g.winner || activeLeaders(g).length <= 1) {
    finishGame(g, ctx);
    return;
  }
  syncTimers(g, ctx.now);
}

// ---------- Fin de tour, reddition ----------

export function pass(g: GameState, leader: LeaderId, ctx: Ctx) {
  assertMyTurn(g, leader);
  const c = g.combat;
  if (c) {
    if (c.stage !== 'advance') throw new GameError("Termine d'abord le combat en cours.");
    doAdvance(g, c, defaultAdvance(g, c));
    endCombat(g, ctx);
    if (g.phase === 'over') return;
  }
  endTurn(g, ctx);
  syncTimers(g, ctx.now);
}

export function surrender(g: GameState, leader: LeaderId, ctx: Ctx) {
  const p = activePlayer(g, leader);
  const c = g.combat;
  if (c && (c.attacker === leader || c.defender === leader)) throw new GameError('Impossible de se rendre pendant un combat.');
  p.status = 'surrendered';
  p.money = 0;
  p.reserve = emptyReserve();
  for (const id of TERRITORY_IDS) {
    const t = g.territories[id];
    if (t.owner === leader) {
      t.owner = null;
      delete t.moved;
    }
  }
  g.ships = g.ships.filter((s) => s.owner !== leader);
  log(g, ctx.now, `${leaderName(leader)} se rend. Ses territoires deviennent neutres.`, 'surrender', [leader]);
  if (checkVictory(g)) {
    finishGame(g, ctx);
    return;
  }
  if (g.turn?.leader === leader) endTurn(g, ctx);
  if (g.placement) {
    g.placement.ready = g.placement.ready.filter((l) => l !== leader);
    checkPlacementDone(g, ctx);
  }
  syncTimers(g, ctx.now);
}

// ---------- Pause, connexions ----------

export function pause(g: GameState, by: string, ctx: Ctx) {
  if (g.phase === 'over') throw new GameError('La partie est terminée.');
  if (g.pause) throw new GameError('La partie est déjà en pause.');
  g.pause = { by, at: ctx.now, auto: false };
  syncTimers(g, ctx.now);
}

export function resume(g: GameState, ctx: Ctx) {
  if (!g.pause) throw new GameError("La partie n'est pas en pause.");
  if (!activeLeaders(g).some((l) => g.players[l]!.connected)) throw new GameError('Aucun joueur connecté.');
  g.pause = null;
  syncTimers(g, ctx.now);
}

export function setConnected(g: GameState, leader: LeaderId, connected: boolean, ctx: Ctx) {
  const p = g.players[leader];
  if (!p || p.connected === connected) return;
  p.connected = connected;
  if (p.status !== 'active' || g.phase === 'over') return;
  if (!connected) {
    log(g, ctx.now, `${leaderName(leader)} est déconnecté.`, 'info', [leader]);
    if (g.turn?.leader === leader) g.turn.grace = newTimer(DISCONNECT_GRACE_MS, ctx.now);
    if (!activeLeaders(g).some((l) => g.players[l]!.connected)) autoPause(g, ctx);
    checkPlacementDone(g, ctx);
  } else {
    log(g, ctx.now, `${leaderName(leader)} est de retour.`, 'info', [leader]);
    if (g.turn?.leader === leader) g.turn.grace = null;
    if (g.pause?.auto) g.pause = null;
  }
  syncTimers(g, ctx.now);
}

// ---------- Temps ----------

/** Lecture non rétrécie par TypeScript (l'état change pendant les appels). */
const isOver = (g: GameState) => g.phase === 'over';

/** Fait avancer la partie jusqu'à `ctx.now`. Renvoie true si l'état a changé. */
export function tick(g: GameState, ctx: Ctx): boolean {
  let changed = false;
  for (let guard = 0; guard < 50; guard++) {
    if (g.phase === 'over' || g.pause) break;
    const now = ctx.now;
    const c = g.combat;
    if (c && c.stage === 'shake') {
      if (c.robot && expired(c.robot, now) && !c.dice.defender) {
        c.dice.defender = rollDice(ctx.rng);
        c.robot = null;
        if (c.dice.attacker) resolve(g, ctx);
        changed = true;
        continue;
      }
      if (expired(c.timer, now)) {
        c.dice.attacker ??= rollDice(ctx.rng);
        c.dice.defender ??= rollDice(ctx.rng);
        resolve(g, ctx);
        changed = true;
        continue;
      }
    } else if (c && c.stage === 'result') {
      if (expired(c.timer, now)) {
        finishResult(g, ctx);
        syncTimers(g, now);
        changed = true;
        continue;
      }
    }
    const t = g.turn;
    if (t && (!g.combat || g.combat.stage === 'advance') && (expired(t.timer, now) || (t.grace && expired(t.grace, now)))) {
      const why = t.grace && expired(t.grace, now) ? 'déconnecté' : 'temps écoulé';
      if (g.combat?.stage === 'advance') {
        doAdvance(g, g.combat, defaultAdvance(g, g.combat));
        endCombat(g, ctx);
        if (isOver(g)) { changed = true; break; }
      }
      log(g, now, `Fin du tour de ${leaderName(t.leader)} (${why}).`, 'info', [t.leader]);
      endTurn(g, ctx);
      syncTimers(g, now);
      changed = true;
      continue;
    }
    if (g.placement && expired(g.placement.timer, now)) {
      endPlacement(g, ctx);
      syncTimers(g, now);
      changed = true;
      continue;
    }
    break;
  }
  syncTimers(g, ctx.now);
  return changed;
}

export function describeEngaged(c: CombatState): string {
  return describeTroops(c.engaged);
}
