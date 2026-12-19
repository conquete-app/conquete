import { describe, expect, it } from 'vitest';
import { TERRITORIES, TERR, TERRITORY_IDS } from '../src/shared/map/graph';
import { LEADERS } from '../src/shared/constants';
import geo from '../src/client/map/geo.json';

describe('carte', () => {
  it('compte 82 territoires aux identifiants uniques', () => {
    expect(TERRITORIES).toHaveLength(82);
    expect(new Set(TERRITORY_IDS).size).toBe(82);
  });

  it('respecte le nombre de territoires par zone', () => {
    const count = (z: string) => TERRITORIES.filter((t) => t.zone === z).length;
    expect(count('joueurs')).toBe(16);
    expect(count('europe')).toBe(17);
    expect(count('urss')).toBe(7);
    expect(count('asie')).toBe(13);
    expect(count('afrique')).toBe(11);
    expect(count('ameriques')).toBe(14);
    expect(count('oceanie')).toBe(4);
  });

  it('a les 16 capitales attendues', () => {
    const caps = TERRITORIES.filter((t) => t.capital).map((t) => t.capital).sort();
    expect(caps).toEqual([
      'Ankara', 'Berlin', 'Buenos Aires', 'Le Caire', 'Londres', 'Madrid', 'Mexico', 'Moscou', 'New Delhi',
      'Ottawa', 'Paris', 'Pékin', 'Rio de Janeiro', 'Rome', 'Tokyo', 'Washington',
    ].sort());
  });

  it('a un graphe symétrique (terre et détroits)', () => {
    for (const t of TERRITORIES) {
      for (const n of t.land) {
        expect(TERR[n], `${t.id} → ${n}`).toBeDefined();
        expect(TERR[n].land, `${n} devrait avoir ${t.id} comme voisin`).toContain(t.id);
      }
      for (const n of t.strait) {
        expect(TERR[n].strait, `détroit ${n} ↔ ${t.id}`).toContain(t.id);
        expect(t.land).not.toContain(n);
      }
      expect(t.land).not.toContain(t.id);
    }
  });

  it('a exactement les 11 détroits du règlement', () => {
    const pairs = new Set<string>();
    for (const t of TERRITORIES) for (const n of t.strait) pairs.add([t.id, n].sort().join('|'));
    const expected = [
      ['grande-bretagne', 'france'], ['grande-bretagne', 'irlande'], ['espagne', 'maroc'], ['danemark', 'scandinavie'],
      ['tokyo', 'coree'], ['alaska', 'extreme-orient'], ['indochine-siam', 'indes-neerlandaises'],
      ['australie-est', 'nouvelle-guinee'], ['afrique-est', 'madagascar'], ['arabie', 'iran-afghanistan'],
      ['philippines', 'indes-neerlandaises'],
    ].map((p) => p.sort().join('|'));
    expect([...pairs].sort()).toEqual(expected.sort());
  });

  it('relie les territoires de départ de chaque pays par la terre (sauf Tokyo, une île)', () => {
    for (const info of Object.values(LEADERS)) {
      const start = info.start.filter((id) => id !== 'tokyo');
      const seen = new Set([start[0]]);
      const queue = [start[0]];
      while (queue.length) {
        const cur = queue.shift()!;
        for (const n of TERR[cur].land) if (start.includes(n) && !seen.has(n)) { seen.add(n); queue.push(n); }
      }
      expect([...seen].sort(), info.country).toEqual([...start].sort());
    }
    expect(TERR.tokyo.land).toHaveLength(0);
  });

  it('rend chaque territoire atteignable (terre, détroits et mer pour les côtes)', () => {
    const coastal = TERRITORIES.filter((t) => t.coastal).map((t) => t.id);
    const seen = new Set(['berlin']);
    const queue = ['berlin'];
    while (queue.length) {
      const cur = queue.shift()!;
      const next = [...TERR[cur].land, ...TERR[cur].strait, ...(TERR[cur].coastal ? coastal : [])];
      for (const n of next) if (!seen.has(n)) { seen.add(n); queue.push(n); }
    }
    expect(seen.size).toBe(82);
  });

  it('a une géométrie pour chaque territoire', () => {
    for (const id of TERRITORY_IDS) {
      const g = (geo.territories as Record<string, { d: string; label: number[]; sea: number[] | null }>)[id];
      expect(g, id).toBeDefined();
      expect(g.d.length).toBeGreaterThan(20);
      if (TERR[id].coastal) expect(g.sea, `ancrage maritime de ${id}`).not.toBeNull();
    }
  });

  it('marque les pays enclavés comme non côtiers', () => {
    for (const id of ['baviere', 'autriche', 'tchecoslovaquie', 'hongrie', 'bielorussie', 'mongolie', 'mongolie-interieure', 'kazakhstan']) {
      expect(TERR[id].coastal, id).toBe(false);
    }
    for (const id of ['berlin', 'rome', 'tokyo', 'grande-bretagne', 'islande', 'madagascar']) expect(TERR[id].coastal, id).toBe(true);
  });
});
