import { describe, expect, it } from 'vitest';
import type { GameState, LeaderId, Troops } from '../src/shared/types';
import {
  advance, applyLosses, attack, buy, createGame, GameError, incomeOf, move, navalAttack, pass, pause, place, ready,
  remaining, resume, setConnected, shake, shipsNeeded, surrender, tick, troops, value, freshTroops, analyzeMove,
  moveDestinations, attackTargets, continueCombat, resultWaiting, type Ctx,
} from '../src/shared/engine';
import { PLACEMENT_MS, RESULT_MS, SHAKE_MS, TURN_MS } from '../src/shared/constants';

// Dés truqués : la valeur v sort quand rng() renvoie (v - 0.5) / 6.
const die = (v: number) => (v - 0.5) / 6;

class Clock implements Ctx {
  now = 1_000_000;
  queue: number[] = [];
  rng = () => (this.queue.length ? this.queue.shift()! : 0.5);
  dice(...vals: number[]) { this.queue.push(...vals.map(die)); return this; }
  advance(ms: number) { this.now += ms; return this; }
}

function setup(leaders: LeaderId[] = ['de', 'su']) {
  const clock = new Clock();
  const g = createGame(leaders.map((l, i) => ({ leader: l, memberId: `m${i}`, name: `J${i}` })), clock, { order: leaders });
  return { g, clock };
}

function setT(g: GameState, id: string, owner: LeaderId | null, t: Troops) {
  g.territories[id] = { owner, troops: { ...t } };
}

/** Lance une attaque et fait gagner `winner` (dés 6+6 contre 1+1). */
function fight(g: GameState, clock: Clock, from: string, to: string, sel: Partial<Troops> & { mode?: 'land' | 'air' | 'sea' }, winner: 'attacker' | 'defender') {
  const attacker = g.current!;
  attack(g, attacker, from, to, { inf: 0, tank: 0, plane: 0, ...sel }, clock);
  const c = g.combat!;
  const [a, d] = winner === 'attacker' ? [6, 1] : [1, 6];
  clock.dice(a, a);
  shake(g, attacker, clock);
  if (c.defender) {
    clock.dice(d, d);
    shake(g, c.defender, clock);
  } else {
    clock.dice(d, d);
    tick(g, clock.advance(3000));
  }
  return c;
}

describe('rendre la monnaie', () => {
  it('suit les exemples du règlement', () => {
    expect(applyLosses(troops(40), 36)).toEqual(troops(4));
    expect(applyLosses(troops(40), 10)).toEqual(troops(30));
    expect(applyLosses(troops(40), 50)).toEqual(troops(0));
    expect(applyLosses(troops(0, 1), 3)).toEqual(troops(2));
    expect(applyLosses(troops(0, 0, 1), 3)).toEqual(troops(2, 1, 0));
  });
  it('retire les plus faibles en premier', () => {
    expect(applyLosses(troops(2, 1, 1), 4)).toEqual(troops(3, 0, 1));
    expect(applyLosses(troops(1, 3), 12)).toEqual(troops(4, 0));
    expect(applyLosses(troops(0, 2, 1), 10)).toEqual(troops(0, 0, 1));
    expect(value(applyLosses(troops(3, 2, 2), 17))).toBe(33 - 17);
  });
  it('calcule les navires nécessaires', () => {
    expect(shipsNeeded(troops(15))).toBe(1);
    expect(shipsNeeded(troops(0, 3))).toBe(1);
    expect(shipsNeeded(troops(5, 0, 1))).toBe(1);
    expect(shipsNeeded(troops(0, 0, 3))).toBe(3);
    expect(shipsNeeded(troops(16))).toBe(2);
  });
});

describe('départ', () => {
  it('installe joueurs et neutres', () => {
    const { g } = setup(['de', 'su']);
    expect(g.territories.berlin).toMatchObject({ owner: 'de', troops: troops(4) });
    expect(g.territories.rhenanie).toMatchObject({ owner: 'de', troops: troops(1) });
    expect(g.territories.moscou.troops).toEqual(troops(4));
    expect(g.players.de!.money).toBe(200);
    // Dirigeants absents : capitale neutre à 5, autres territoires à 1.
    expect(g.territories.rome).toMatchObject({ owner: null, troops: troops(5) });
    expect(g.territories['italie-nord']).toMatchObject({ owner: null, troops: troops(1) });
    expect(g.territories.tokyo.troops).toEqual(troops(5));
    expect(g.territories.france).toMatchObject({ owner: null, troops: troops(5) });
    expect(g.territories.pologne).toMatchObject({ owner: null, troops: troops(1) });
    expect(g.current).toBe('de');
    expect(incomeOf(g, 'de')).toBe(300);
  });
});

describe('combats (exemples du règlement)', () => {
  it('36 contre 40, l\'attaquant gagne : 40 → 4, non conquis', () => {
    const { g, clock } = setup();
    setT(g, 'berlin', 'de', troops(37));
    setT(g, 'pologne', null, troops(40));
    const c = fight(g, clock, 'berlin', 'pologne', { inf: 36 }, 'attacker');
    expect(c.winner).toBe('attacker');
    expect(g.territories.pologne.troops).toEqual(troops(4));
    expect(g.territories.pologne.owner).toBeNull();
    expect(g.territories.berlin.troops).toEqual(troops(37));
  });

  it('36 contre 40, le défenseur gagne : l\'attaquant perd ses 36', () => {
    const { g, clock } = setup();
    setT(g, 'berlin', 'de', troops(37));
    setT(g, 'pologne', null, troops(40));
    fight(g, clock, 'berlin', 'pologne', { inf: 36 }, 'defender');
    expect(g.territories.berlin.troops).toEqual(troops(1));
    expect(g.territories.pologne.troops).toEqual(troops(40));
  });

  it('10 contre 40 : 40 → 30, les attaquants restent chez eux', () => {
    const { g, clock } = setup();
    setT(g, 'berlin', 'de', troops(11));
    setT(g, 'pologne', 'su', troops(40));
    fight(g, clock, 'berlin', 'pologne', { inf: 10 }, 'attacker');
    expect(g.territories.pologne).toMatchObject({ owner: 'su', troops: troops(30) });
    expect(g.territories.berlin.troops).toEqual(troops(11));
  });

  it('50 contre 40 : territoire conquis, puis avancée des troupes', () => {
    const { g, clock } = setup();
    setT(g, 'berlin', 'de', troops(51));
    setT(g, 'pologne', null, troops(40));
    const c = fight(g, clock, 'berlin', 'pologne', { inf: 50 }, 'attacker');
    expect(c.conquered).toBe(true);
    expect(g.territories.pologne.owner).toBe('de');
    tick(g, clock.advance(RESULT_MS + 10));
    expect(g.combat?.stage).toBe('advance');
    expect(() => advance(g, 'de', troops(51), clock)).toThrow(GameError);
    advance(g, 'de', troops(30), clock);
    expect(g.territories.pologne.troops).toEqual(troops(30));
    expect(g.territories.berlin.troops).toEqual(troops(21));
    expect(g.combat).toBeNull();
    expect(g.turn!.attackUsed).toBe(true);
    // Les troupes qui ont avancé ne peuvent plus bouger ce tour.
    expect(freshTroops(g, 'pologne')).toEqual(troops(0));
  });

  it('3 contre un char : le char devient 2 fantassins', () => {
    const { g, clock } = setup();
    setT(g, 'berlin', 'de', troops(4));
    setT(g, 'pologne', 'su', troops(0, 1));
    fight(g, clock, 'berlin', 'pologne', { inf: 3 }, 'attacker');
    expect(g.territories.pologne.troops).toEqual(troops(2));
  });

  it('3 contre un avion : 1 char + 2 fantassins', () => {
    const { g, clock } = setup();
    setT(g, 'berlin', 'de', troops(4));
    setT(g, 'pologne', 'su', troops(0, 0, 1));
    fight(g, clock, 'berlin', 'pologne', { inf: 3 }, 'attacker');
    expect(g.territories.pologne.troops).toEqual(troops(2, 1, 0));
  });

  it('égalité : le défenseur gagne', () => {
    const { g, clock } = setup();
    setT(g, 'berlin', 'de', troops(5));
    attack(g, 'de', 'berlin', 'pologne', troops(4), clock);
    clock.dice(3, 4);
    shake(g, 'de', clock);
    clock.dice(5, 2);
    tick(g, clock.advance(3000));
    expect(g.combat!.winner).toBe('defender');
    expect(g.territories.berlin.troops).toEqual(troops(1));
  });

  it('une seule attaque par tour, et une troupe reste toujours', () => {
    const { g, clock } = setup();
    expect(() => attack(g, 'de', 'berlin', 'pologne', troops(4), clock)).toThrow(/rester/);
    fight(g, clock, 'berlin', 'pologne', { inf: 1 }, 'defender');
    tick(g, clock.advance(RESULT_MS + 10));
    expect(() => attack(g, 'de', 'berlin', 'tchecoslovaquie', troops(1), clock)).toThrow(/Une seule attaque/);
  });

  it('le défenseur qui ne secoue pas lance ses dés au bout de 10 s', () => {
    const { g, clock } = setup();
    setT(g, 'berlin', 'de', troops(5));
    setT(g, 'pologne', 'su', troops(3));
    attack(g, 'de', 'berlin', 'pologne', troops(4), clock);
    clock.dice(6, 6);
    shake(g, 'de', clock);
    tick(g, clock.advance(SHAKE_MS - 100));
    expect(g.combat!.stage).toBe('shake');
    clock.dice(1, 1);
    tick(g, clock.advance(200));
    expect(g.combat!.stage).toBe('result');
    expect(g.combat!.winner).toBe('attacker');
  });

  it('contre un neutre, le robot lance les dés du défenseur', () => {
    const { g, clock } = setup();
    attack(g, 'de', 'berlin', 'pologne', troops(2), clock);
    expect(g.combat!.defender).toBeNull();
    clock.dice(2, 2);
    tick(g, clock.advance(3000));
    expect(g.combat!.dice.defender).toEqual([2, 2]);
    expect(g.combat!.stage).toBe('shake');
    clock.dice(5, 5);
    shake(g, 'de', clock);
    expect(g.combat!.winner).toBe('attacker');
    expect(g.territories.pologne.owner).toBe('de');
  });
});

describe('argent et achats', () => {
  it('verse 50 par territoire et 150 par capitale à la fin de la manche', () => {
    const { g, clock } = setup();
    setT(g, 'france', 'de', troops(1));
    setT(g, 'pologne', 'de', troops(1));
    expect(incomeOf(g, 'de')).toBe(300 + 150 + 50);
    pass(g, 'de', clock);
    pass(g, 'su', clock);
    expect(g.phase).toBe('placement');
    expect(g.players.de!.money).toBe(200 + 500);
    expect(g.players.su!.money).toBe(200 + 300);
  });

  it('achète à tout moment, dans la limite de son argent', () => {
    const { g, clock } = setup();
    buy(g, 'su', { inf: 2 }, clock); // pendant le tour de l'autre
    expect(g.players.su!.money).toBe(0);
    expect(g.players.su!.reserve.inf).toBe(2);
    expect(() => buy(g, 'de', { tank: 1 }, clock)).toThrow(/argent/);
    g.players.de!.money = 2600;
    buy(g, 'de', { plane: 1, ship: 1, inf: 6 }, clock);
    expect(g.players.de!.money).toBe(0);
  });

  it('pose les renforts pendant le placement, sur ses territoires', () => {
    const { g, clock } = setup();
    buy(g, 'de', { inf: 2 }, clock);
    expect(() => place(g, 'de', 'inf', 'berlin', 1, clock)).toThrow(/placement/);
    pass(g, 'de', clock);
    pass(g, 'su', clock);
    expect(() => place(g, 'de', 'inf', 'pologne', 1, clock)).toThrow();
    place(g, 'de', 'inf', 'autriche', 2, clock);
    expect(g.territories.autriche.troops.inf).toBe(3);
    g.players.de!.reserve.ship = 1;
    expect(() => place(g, 'de', 'ship', 'baviere', 1, clock)).toThrow(/côtier/);
    place(g, 'de', 'ship', 'berlin', 1, clock);
    expect(g.ships).toHaveLength(1);
  });

  it('garde en réserve les troupes non posées', () => {
    const { g, clock } = setup();
    g.players.de!.reserve.inf = 3;
    pass(g, 'de', clock);
    pass(g, 'su', clock);
    tick(g, clock.advance(PLACEMENT_MS + 10));
    expect(g.phase).toBe('turn');
    expect(g.round).toBe(2);
    expect(g.players.de!.reserve.inf).toBe(3);
  });
});

describe('déplacements', () => {
  it('infanterie : 1 territoire', () => {
    const { g, clock } = setup(['su', 'de']);
    move(g, 'su', 'moscou', 'leningrad', { inf: 2 }, clock);
    expect(g.territories.leningrad.troops.inf).toBe(3);
    expect(() => move(g, 'su', 'ukraine', 'leningrad', { inf: 1 }, clock)).toThrow();
  });

  it('une troupe déplacée ne peut que revenir à son point de départ', () => {
    const { g, clock } = setup(['su', 'de']);
    move(g, 'su', 'moscou', 'leningrad', { inf: 2 }, clock);
    expect(() => move(g, 'su', 'leningrad', 'volga', { inf: 2 }, clock)).toThrow(/revenir/);
    move(g, 'su', 'leningrad', 'volga', { inf: 1 }, clock); // le fantassin d'origine peut bouger
    move(g, 'su', 'leningrad', 'moscou', { inf: 2 }, clock); // retour
    move(g, 'su', 'moscou', 'ukraine', { inf: 3 }, clock); // redevenus libres
    expect(g.territories.ukraine.troops.inf).toBe(4);
  });

  it('char : 2 territoires en passant uniquement par les siens', () => {
    const { g, clock } = setup();
    g.territories.berlin.troops.tank = 2;
    move(g, 'de', 'berlin', 'autriche', { tank: 1 }, clock); // via la Bavière
    expect(g.territories.autriche.troops.tank).toBe(1);
    setT(g, 'baviere', null, troops(1));
    expect(() => move(g, 'de', 'berlin', 'autriche', { tank: 1 }, clock)).toThrow();
  });

  it('avion : partout chez soi, au-dessus des détroits mais jamais d\'un océan', () => {
    const { g, clock } = setup(['jp', 'de']);
    g.territories.mandchourie.troops.plane = 1;
    move(g, 'jp', 'mandchourie', 'tokyo', { plane: 1 }, clock); // détroit de Corée
    expect(g.territories.tokyo.troops.plane).toBe(1);
    setT(g, 'philippines', 'jp', troops(1));
    g.territories.coree.troops.plane = 1;
    expect(() => move(g, 'jp', 'coree', 'philippines', { plane: 1 }, clock)).toThrow(/mer|navire/);
  });

  it('un avion emmène jusqu\'à 5 fantassins', () => {
    const { g, clock } = setup(['jp', 'de']);
    g.territories.coree.troops = troops(8, 0, 1);
    expect(() => move(g, 'jp', 'coree', 'tokyo', { inf: 6, plane: 1 }, clock)).toThrow();
    move(g, 'jp', 'coree', 'tokyo', { inf: 5, plane: 1 }, clock);
    expect(g.territories.tokyo.troops).toEqual(troops(9, 0, 1));
  });

  it('pas de traversée de la mer sans navire', () => {
    const { g, clock } = setup(['jp', 'de']);
    g.territories.coree.troops = troops(5, 1);
    expect(() => move(g, 'jp', 'coree', 'tokyo', { inf: 2 }, clock)).toThrow(/navire/);
    expect(() => move(g, 'jp', 'coree', 'tokyo', { tank: 1 }, clock)).toThrow(/navire/);
  });

  it('un navire transporte 15 unités vers une autre côte', () => {
    const { g, clock } = setup(['jp', 'de']);
    g.territories.coree.troops = troops(11, 1);
    g.ships.push({ id: 's1', owner: 'jp', at: 'coree', movedFrom: null });
    const a = analyzeMove(g, 'jp', 'coree', 'tokyo', { inf: 11, tank: 1, plane: 0, ships: 0 });
    expect(a.ok).toBe(false);
    move(g, 'jp', 'coree', 'tokyo', { inf: 10, tank: 1, ships: 1 }, clock);
    expect(g.territories.tokyo.troops).toEqual(troops(14, 1));
    expect(g.ships[0].at).toBe('tokyo');
    expect(moveDestinations(g, 'jp', 'tokyo').has('coree')).toBe(true);
    // Le navire peut revenir (annulation) avec ses troupes.
    move(g, 'jp', 'tokyo', 'coree', { inf: 10, tank: 1, ships: 1 }, clock);
    expect(g.ships[0]).toMatchObject({ at: 'coree', movedFrom: null });
    expect(freshTroops(g, 'coree')).toEqual(troops(11, 1));
  });

  it('on ne se déplace que chez soi', () => {
    const { g, clock } = setup();
    expect(() => move(g, 'de', 'berlin', 'pologne', { inf: 1 }, clock)).toThrow(/chez soi/);
    expect(() => move(g, 'su', 'moscou', 'leningrad', { inf: 1 }, clock)).toThrow(/ton tour/);
  });
});

describe('mer', () => {
  it('attaque par navire : réussite, débarquement, le navire reste au large', () => {
    const { g, clock } = setup(['it', 'de']);
    g.territories.rome.troops = troops(20);
    g.ships.push({ id: 's1', owner: 'it', at: 'rome', movedFrom: null });
    expect(attackTargets(g, 'it', 'rome').get('bresil-sud')).toContain('sea');
    const c = fight(g, clock, 'rome', 'bresil-sud', { inf: 15 }, 'attacker');
    expect(c.mode).toBe('sea');
    expect(g.territories['bresil-sud']).toMatchObject({ owner: 'it', troops: troops(15) });
    expect(g.territories.rome.troops).toEqual(troops(5));
    expect(g.ships[0].at).toBe('bresil-sud');
    tick(g, clock.advance(RESULT_MS + 10));
    expect(g.combat).toBeNull(); // pas de choix d'avancée : les troupes ont débarqué
  });

  it('attaque par navire ratée : le navire coule avec ses troupes', () => {
    const { g, clock } = setup(['it', 'de']);
    g.territories.rome.troops = troops(20);
    g.ships.push({ id: 's1', owner: 'it', at: 'rome', movedFrom: null }, { id: 's2', owner: 'it', at: 'rome', movedFrom: null });
    expect(() => attack(g, 'it', 'rome', 'bresil-sud', troops(19, 0, 0), clock)).not.toThrow();
    const c = g.combat!;
    expect(c.ships).toHaveLength(2);
    clock.dice(1, 1);
    shake(g, 'it', clock);
    clock.dice(6, 6);
    tick(g, clock.advance(3000));
    expect(g.ships).toHaveLength(0);
    expect(g.territories.rome.troops).toEqual(troops(1));
  });

  it('bataille navale : le perdant coule', () => {
    const { g, clock } = setup(['it', 'de']);
    g.ships.push({ id: 's1', owner: 'it', at: 'rome', movedFrom: null }, { id: 's2', owner: 'de', at: 'berlin', movedFrom: null });
    navalAttack(g, 'it', 's1', 's2', clock);
    clock.dice(4, 4);
    shake(g, 'it', clock);
    clock.dice(4, 4);
    shake(g, 'de', clock);
    expect(g.combat!.winner).toBe('defender');
    expect(g.ships.map((s) => s.id)).toEqual(['s2']);
  });

  it('attaque par les airs au-dessus d\'un détroit', () => {
    const { g, clock } = setup(['jp', 'de']);
    setT(g, 'coree', null, troops(1));
    g.territories.tokyo.troops = troops(10, 1, 2);
    expect(() => attack(g, 'jp', 'tokyo', 'coree', { inf: 2, tank: 1, plane: 0 }, clock)).toThrow();
    const c = fight(g, clock, 'tokyo', 'coree', { inf: 10, plane: 2 }, 'attacker');
    expect(c.mode).toBe('air');
    tick(g, clock.advance(RESULT_MS + 10));
    expect(() => advance(g, 'jp', { tank: 1, plane: 1 }, clock)).toThrow();
    advance(g, 'jp', { inf: 5, plane: 1 }, clock);
    expect(g.territories.coree.troops).toEqual(troops(5, 0, 1));
  });
});

describe('capitale, élimination, reddition, victoire', () => {
  it('prendre la capitale élimine le joueur et récupère ses territoires vides', () => {
    const { g, clock } = setup(['su', 'de', 'it']);
    setT(g, 'pologne', 'su', troops(30));
    g.players.de!.money = 999;
    g.players.de!.reserve.tank = 2;
    g.ships.push({ id: 's9', owner: 'de', at: 'berlin', movedFrom: null });
    const c = fight(g, clock, 'pologne', 'berlin', { inf: 10 }, 'attacker');
    expect(c.eliminated).toBe('de');
    expect(g.players.de!.status).toBe('eliminated');
    expect(g.players.de!.money).toBe(0);
    expect(g.players.de!.reserve.tank).toBe(0);
    expect(g.ships).toHaveLength(0);
    for (const id of ['rhenanie', 'baviere', 'autriche']) expect(g.territories[id]).toMatchObject({ owner: 'su', troops: troops(0) });
    expect(g.phase).toBe('turn');
    // Un territoire vide se prend avec une seule unité gagnante.
    tick(g, clock.advance(RESULT_MS + 10));
    advance(g, 'su', { inf: 10 }, clock);
    pass(g, 'su', clock);
    expect(g.current).toBe('it');
  });

  it('dernier joueur en jeu : victoire', () => {
    const { g, clock } = setup(['su', 'de']);
    setT(g, 'pologne', 'su', troops(30));
    fight(g, clock, 'pologne', 'berlin', { inf: 10 }, 'attacker');
    expect(g.winner).toBe('su');
    tick(g, clock.advance(RESULT_MS + 10));
    expect(g.phase).toBe('over');
    expect(g.territories.berlin.owner).toBe('su');
  });

  it('se rendre : territoires neutres avec leurs troupes, navires perdus', () => {
    const { g, clock } = setup(['de', 'su', 'it']);
    g.territories.rome.troops = troops(3, 1);
    g.ships.push({ id: 's1', owner: 'it', at: 'rome', movedFrom: null });
    surrender(g, 'it', clock);
    expect(g.players.it!.status).toBe('surrendered');
    expect(g.territories.rome).toMatchObject({ owner: null, troops: troops(3, 1) });
    expect(g.ships).toHaveLength(0);
    expect(g.phase).toBe('turn');
    surrender(g, 'su', clock);
    expect(g.phase).toBe('over');
    expect(g.winner).toBe('de');
  });

  it('impossible de se rendre pendant son combat', () => {
    const { g, clock } = setup(['de', 'su']);
    attack(g, 'de', 'berlin', 'pologne', troops(1), clock);
    expect(() => surrender(g, 'de', clock)).toThrow(/combat/);
  });
});

describe('chronos, pause, déconnexion', () => {
  it('le tour s\'arrête après 90 s', () => {
    const { g, clock } = setup();
    tick(g, clock.advance(TURN_MS - 10));
    expect(g.current).toBe('de');
    tick(g, clock.advance(20));
    expect(g.current).toBe('su');
  });

  it('le chrono se fige pendant les dés, puis le tour s\'arrête si le temps est écoulé', () => {
    const { g, clock } = setup();
    tick(g, clock.advance(TURN_MS - 1000));
    setT(g, 'berlin', 'de', troops(5));
    attack(g, 'de', 'berlin', 'pologne', troops(2), clock);
    tick(g, clock.advance(5000));
    expect(remaining(g.turn!.timer, clock.now)).toBe(1000);
    clock.dice(1, 1, 6, 6);
    tick(g, clock.advance(SHAKE_MS));
    expect(g.combat!.stage).toBe('result');
    tick(g, clock.advance(RESULT_MS + 10));
    expect(g.current).toBe('de');
    tick(g, clock.advance(1010));
    expect(g.current).toBe('su');
  });

  it('pause : tous les chronos se figent', () => {
    const { g, clock } = setup();
    pause(g, 'J0', clock);
    tick(g, clock.advance(TURN_MS * 3));
    expect(g.current).toBe('de');
    resume(g, clock);
    expect(remaining(g.turn!.timer, clock.now)).toBe(TURN_MS);
  });

  it('le tour d\'un joueur déconnecté est passé ; il peut être attaqué', () => {
    const { g, clock } = setup(['de', 'su', 'it']);
    setConnected(g, 'su', false, clock);
    pass(g, 'de', clock);
    expect(g.current).toBe('it');
    setConnected(g, 'su', true, clock);
    pass(g, 'it', clock);
    expect(g.phase).toBe('placement');
  });

  it('un joueur qui se déconnecte pendant son tour le perd après un court délai', () => {
    const { g, clock } = setup(['de', 'su']);
    setConnected(g, 'de', false, clock);
    tick(g, clock.advance(10_500));
    expect(g.current).toBe('su');
  });

  it('placement : fin anticipée quand tout le monde est prêt, puis nouvelle manche', () => {
    const { g, clock } = setup(['de', 'su']);
    pass(g, 'de', clock);
    pass(g, 'su', clock);
    ready(g, 'de', clock);
    expect(g.phase).toBe('placement');
    ready(g, 'su', clock);
    expect(g.phase).toBe('turn');
    expect(g.round).toBe(2);
    expect(g.current).toBe('de');
  });

  it('pause automatique si plus personne n\'est connecté', () => {
    const { g, clock } = setup(['de', 'su']);
    setConnected(g, 'de', false, clock);
    setConnected(g, 'su', false, clock);
    expect(g.pause?.auto).toBe(true);
    tick(g, clock.advance(TURN_MS * 10));
    expect(g.round).toBe(1);
    setConnected(g, 'su', true, clock);
    expect(g.pause).toBeNull();
  });
});

describe('« Continuer » après le verdict', () => {
  it('contre les neutres, le « Continuer » de l\'attaquant passe le résultat aussitôt', () => {
    const { g, clock } = setup();
    setT(g, 'berlin', 'de', troops(11));
    setT(g, 'pologne', null, troops(40));
    fight(g, clock, 'berlin', 'pologne', { inf: 10 }, 'attacker');
    expect(g.combat!.stage).toBe('result');
    expect(resultWaiting(g)).toEqual(['de']);
    continueCombat(g, 'de', clock);
    expect(g.combat).toBeNull();
    expect(g.turn!.attackUsed).toBe(true);
  });

  it('après une conquête, il mène directement au choix des troupes qui avancent', () => {
    const { g, clock } = setup();
    setT(g, 'berlin', 'de', troops(51));
    setT(g, 'pologne', null, troops(40));
    fight(g, clock, 'berlin', 'pologne', { inf: 50 }, 'attacker');
    continueCombat(g, 'de', clock);
    expect(g.combat!.stage).toBe('advance');
  });

  it('contre un joueur, il faut le « Continuer » des deux camps', () => {
    const { g, clock } = setup();
    setT(g, 'berlin', 'de', troops(11));
    setT(g, 'pologne', 'su', troops(40));
    fight(g, clock, 'berlin', 'pologne', { inf: 10 }, 'attacker');
    continueCombat(g, 'de', clock);
    continueCombat(g, 'de', clock); // deux fois : sans effet
    expect(g.combat!.stage).toBe('result');
    expect(resultWaiting(g)).toEqual(['su']);
    continueCombat(g, 'su', clock);
    expect(g.combat).toBeNull();
  });

  it('défenseur déconnecté : le « Continuer » de l\'attaquant suffit', () => {
    const { g, clock } = setup();
    setT(g, 'berlin', 'de', troops(11));
    setT(g, 'pologne', 'su', troops(40));
    fight(g, clock, 'berlin', 'pologne', { inf: 10 }, 'attacker');
    setConnected(g, 'su', false, clock);
    continueCombat(g, 'de', clock);
    expect(g.combat).toBeNull();
  });

  it('refusé avant le verdict, pour un joueur hors du combat et pendant une pause', () => {
    const { g, clock } = setup(['de', 'su', 'it']);
    setT(g, 'berlin', 'de', troops(11));
    setT(g, 'pologne', 'su', troops(40));
    attack(g, 'de', 'berlin', 'pologne', troops(10), clock);
    expect(() => continueCombat(g, 'de', clock)).toThrow(GameError);
    clock.dice(6, 6);
    shake(g, 'de', clock);
    clock.dice(1, 1);
    shake(g, 'su', clock);
    expect(g.combat!.stage).toBe('result');
    expect(() => continueCombat(g, 'it', clock)).toThrow(GameError);
    pause(g, 'J0', clock);
    expect(() => continueCombat(g, 'de', clock)).toThrow(GameError);
    resume(g, clock);
    continueCombat(g, 'de', clock);
    continueCombat(g, 'su', clock);
    expect(g.combat).toBeNull();
  });
});
