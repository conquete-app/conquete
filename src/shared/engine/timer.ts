import type { Timer } from '../types';

export const newTimer = (ms: number, now: number, running = true): Timer => ({ ms, since: running ? now : null });
export const remaining = (t: Timer, now: number) => (t.since === null ? t.ms : t.ms - (now - t.since));
export const isRunning = (t: Timer | null | undefined) => !!t && t.since !== null;
export const expired = (t: Timer, now: number) => isRunning(t) && remaining(t, now) <= 0;

export function freeze(t: Timer, now: number) {
  if (t.since !== null) {
    t.ms = Math.max(0, remaining(t, now));
    t.since = null;
  }
}

export function run(t: Timer, now: number) {
  if (t.since === null) t.since = now;
}
