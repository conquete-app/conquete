// Graphe de la carte : territoires, voisins terrestres, détroits, côtes.
// Les données sont générées par scripts/map/build-map.mjs.
import raw from './territories.json';
import type { LeaderId } from '../types';

export type Zone = 'joueurs' | 'europe' | 'urss' | 'asie' | 'afrique' | 'ameriques' | 'oceanie';

export interface TerritoryDef {
  id: string;
  name: string;
  zone: Zone;
  /** Nom de la capitale, ou null. */
  capital: string | null;
  /** Dirigeant dont c'est un territoire de départ. */
  home: LeaderId | null;
  coastal: boolean;
  land: string[];
  strait: string[];
}

export const TERRITORIES = raw as TerritoryDef[];
export const TERRITORY_IDS = TERRITORIES.map((t) => t.id);
export const TERR: Record<string, TerritoryDef> = Object.fromEntries(TERRITORIES.map((t) => [t.id, t]));

const LAND = new Map<string, Set<string>>(TERRITORIES.map((t) => [t.id, new Set(t.land)]));
const STRAIT = new Map<string, Set<string>>(TERRITORIES.map((t) => [t.id, new Set(t.strait)]));

export const isLandNeighbor = (a: string, b: string) => LAND.get(a)?.has(b) ?? false;
export const isStraitNeighbor = (a: string, b: string) => STRAIT.get(a)?.has(b) ?? false;
export const landNeighbors = (a: string) => TERR[a]?.land ?? [];
export const straitNeighbors = (a: string) => TERR[a]?.strait ?? [];
export const isCapital = (id: string) => !!TERR[id]?.capital;
export const ZONE_NAMES: Record<Zone, string> = {
  joueurs: 'Joueurs',
  europe: 'Europe',
  urss: "Reste de l'URSS",
  asie: 'Moyen-Orient et Asie',
  afrique: 'Afrique',
  ameriques: 'Amériques',
  oceanie: 'Océanie',
};

export function territoryName(id: string): string {
  return TERR[id]?.name ?? id;
}

type Article = '' | 'le' | 'la' | "l'" | 'les';
const ARTICLES: Record<string, Article> = {
  rhenanie: 'la', baviere: 'la', autriche: "l'", ukraine: "l'", volga: 'la', 'italie-nord': "l'", 'piemont-ligurie': 'le',
  'italie-sud': "l'", coree: 'la', mandchourie: 'la', 'mongolie-interieure': 'la', 'grande-bretagne': 'la', irlande: "l'",
  islande: "l'", france: 'la', espagne: "l'", portugal: 'le', benelux: 'le', danemark: 'le', scandinavie: 'la', finlande: 'la',
  pologne: 'la', 'pays-baltes': 'les', tchecoslovaquie: 'la', hongrie: "l'", roumanie: 'la', yougoslavie: 'la',
  'balkans-sud': 'les', bielorussie: 'la', caucase: 'le', oural: "l'", kazakhstan: 'le', 'siberie-occidentale': 'la',
  'siberie-orientale': 'la', 'extreme-orient': "l'", turquie: 'la', 'levant-irak': 'le', 'iran-afghanistan': "l'",
  arabie: "l'", inde: "l'", birmanie: 'la', 'indochine-siam': "l'", 'chine-nord': 'la', 'chine-centrale': 'la',
  'chine-sud': 'la', mongolie: 'la', 'indes-neerlandaises': 'les', philippines: 'les', maroc: 'le', 'algerie-tunisie': "l'",
  libye: 'la', egypte: "l'", soudan: 'le', ethiopie: "l'", 'afrique-occidentale': "l'", 'congo-angola': 'le',
  'afrique-est': "l'", 'afrique-sud': "l'", alaska: "l'", 'canada-ouest': 'le', 'canada-est': 'le', groenland: 'le',
  'etats-unis-ouest': 'les', 'etats-unis-centre': 'les', 'etats-unis-est': 'les', mexique: 'le', 'amerique-centrale': "l'",
  'colombie-venezuela': 'la', andes: 'les', 'bresil-nord': 'le', 'bresil-sud': 'le', argentine: "l'", 'australie-ouest': "l'",
  'australie-est': "l'", 'nouvelle-zelande': 'la', 'nouvelle-guinee': 'la',
};

/** « la Pologne », « l'Ukraine », « les Andes », « Berlin ». */
export function theName(id: string): string {
  const a = ARTICLES[id] ?? '';
  const n = territoryName(id);
  if (a === '') return n;
  return a === "l'" ? `l'${n}` : `${a} ${n}`;
}

/** « de la Pologne », « du Caucase », « des Andes », « de l'Ukraine », « de Berlin ». */
export function ofName(id: string): string {
  const a = ARTICLES[id] ?? '';
  const n = territoryName(id);
  if (a === 'le') return `du ${n}`;
  if (a === 'les') return `des ${n}`;
  if (a === "l'") return `de l'${n}`;
  if (a === 'la') return `de la ${n}`;
  return /^[AEIOUYÉÈÊ]/.test(n) ? `d'${n}` : `de ${n}`;
}

/** Nom au pluriel (« les Andes ») : le verbe s'accorde. */
export const isPluralName = (id: string) => ARTICLES[id] === 'les';

export const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
