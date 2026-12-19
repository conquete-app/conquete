// État global du client (petit magasin réactif, sans dépendance).
import { useSyncExternalStore } from 'react';
import type { RoomView } from '../shared/types';

export type Screen = 'home' | 'join';
export type Overlay = 'manual' | 'settings' | null;
export type MotionState = 'unknown' | 'granted' | 'denied' | 'unsupported';

export interface EmojiEvent {
  key: number;
  from: string;
  emoji: string;
}

export interface AppState {
  connected: boolean;
  everConnected: boolean;
  room: RoomView | null;
  /** clientNow - serverNow, pour afficher les chronos du serveur. */
  clockOffset: number;
  screen: Screen;
  /** Manuel ou réglages, affichés par-dessus l'écran courant (accueil, salon ou partie). */
  overlay: Overlay;
  /** Code reçu par un lien de partage (?code=…), pour pré-remplir « Rejoindre ». */
  joinCode: string;
  name: string;
  music: boolean;
  sfx: boolean;
  motion: MotionState;
  emojis: EmojiEvent[];
  /** Erreur affichée brièvement (actions refusées par le serveur). */
  flash: { key: number; text: string } | null;
}

const LS = {
  name: 'conquete.name',
  music: 'conquete.music',
  sfx: 'conquete.sfx',
};

const read = (k: string) => {
  try { return localStorage.getItem(k); } catch { return null; }
};
export const write = (k: string, v: string | null) => {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* stockage indisponible */ }
};

function initialMotion(): MotionState {
  if (typeof window === 'undefined' || typeof (window as { DeviceMotionEvent?: unknown }).DeviceMotionEvent === 'undefined') return 'unsupported';
  // « granted » est confirmé dès le premier relevé du capteur (voir shake.ts).
  return 'unknown';
}

function initialCode(): string {
  if (typeof location === 'undefined') return '';
  const raw = new URLSearchParams(location.search).get('code') ?? '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

let state: AppState = {
  connected: false,
  everConnected: false,
  room: null,
  clockOffset: 0,
  screen: initialCode() ? 'join' : 'home',
  overlay: null,
  joinCode: initialCode(),
  name: read(LS.name) ?? '',
  music: read(LS.music) !== '0',
  sfx: read(LS.sfx) !== '0',
  motion: initialMotion(),
  emojis: [],
  flash: null,
};

const listeners = new Set<() => void>();

export const store = {
  get: () => state,
  set(patch: Partial<AppState>) {
    state = { ...state, ...patch };
    if ('name' in patch) write(LS.name, state.name);
    if ('music' in patch) write(LS.music, state.music ? '1' : '0');
    if ('sfx' in patch) write(LS.sfx, state.sfx ? '1' : '0');
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => { listeners.delete(l); };
  },
};

export function useApp<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(store.subscribe, () => selector(store.get()));
}

/** Heure estimée du serveur. */
export const serverNow = () => Date.now() - store.get().clockOffset;

let flashKey = 0;
export function flash(text: string) {
  store.set({ flash: { key: ++flashKey, text } });
}

export { LS, read };
