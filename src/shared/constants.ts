import type { BuyType, LeaderId, UnitType } from './types';

export interface LeaderInfo {
  id: LeaderId;
  leader: string;
  country: string;
  capital: string;
  capitalName: string;
  currency: string;
  currencyPlural: string;
  color: string;
  start: string[];
}

export const LEADERS: Record<LeaderId, LeaderInfo> = {
  de: {
    id: 'de', leader: 'Hitler', country: 'Allemagne', capital: 'berlin', capitalName: 'Berlin',
    currency: 'Reichsmark', currencyPlural: 'Reichsmarks', color: '#6B7378',
    start: ['berlin', 'rhenanie', 'baviere', 'autriche'],
  },
  su: {
    id: 'su', leader: 'Staline', country: 'URSS', capital: 'moscou', capitalName: 'Moscou',
    currency: 'Rouble', currencyPlural: 'Roubles', color: '#A63D32',
    start: ['moscou', 'leningrad', 'ukraine', 'volga'],
  },
  it: {
    id: 'it', leader: 'Mussolini', country: 'Italie', capital: 'rome', capitalName: 'Rome',
    currency: 'Lire', currencyPlural: 'Lires', color: '#7E8F6A',
    start: ['rome', 'italie-nord', 'piemont-ligurie', 'italie-sud'],
  },
  jp: {
    id: 'jp', leader: 'Hirohito', country: 'Japon', capital: 'tokyo', capitalName: 'Tokyo',
    currency: 'Yen', currencyPlural: 'Yens', color: '#C08A2E',
    start: ['tokyo', 'coree', 'mandchourie', 'mongolie-interieure'],
  },
};

export const LEADER_IDS: LeaderId[] = ['de', 'su', 'it', 'jp'];

export const UNIT_VALUE: Record<UnitType, number> = { inf: 1, tank: 5, plane: 10 };
export const PRICES: Record<BuyType, number> = { inf: 100, tank: 500, plane: 1200, ship: 800 };
export const UNIT_NAMES: Record<BuyType, { one: string; many: string }> = {
  inf: { one: 'fantassin', many: 'fantassins' },
  tank: { one: 'char', many: 'chars' },
  plane: { one: 'avion', many: 'avions' },
  ship: { one: 'navire', many: 'navires' },
};

export const SHIP_CAPACITY = 15;
export const PLANE_CARRY = 5;

export const START_MONEY = 200;
export const START_CAPITAL_INF = 4;
export const START_OTHER_INF = 1;
export const NEUTRAL_INF = 1;
export const NEUTRAL_CAPITAL_INF = 5;

export const INCOME_TERRITORY = 50;
export const INCOME_CAPITAL = 150;

export const TURN_MS = 90_000;
export const PLACEMENT_MS = 60_000;
export const SHAKE_MS = 10_000;
export const RESULT_MS = 5_000;
export const DISCONNECT_GRACE_MS = 10_000;
export const ROBOT_MIN_MS = 1_400;
export const ROBOT_MAX_MS = 2_800;

export const EMOJIS = ['😂', '💩', '💣', '😭'] as const;
export const EMOJI_COOLDOWN_MS = 2_000;
export const EMOJI_SHOW_MS = 2_000;

export const MAX_PLAYERS = 4;
export const MIN_PLAYERS = 2;
export const ROOM_IDLE_MS = 30 * 60_000;
/** Lettres et chiffres sans 0/O ni 1/I. */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
