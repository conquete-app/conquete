// Secousse du téléphone (DeviceMotionEvent). Sur iOS, il faut une autorisation
// demandée après un geste de l'utilisateur, et le site doit être en HTTPS.
import { useEffect, useRef } from 'react';
import { store } from './store';

type PermissionFn = () => Promise<'granted' | 'denied'>;
const permissionFn = (): PermissionFn | null => {
  if (typeof DeviceMotionEvent === 'undefined') return null;
  const fn = (DeviceMotionEvent as unknown as { requestPermission?: PermissionFn }).requestPermission;
  return typeof fn === 'function' ? fn.bind(DeviceMotionEvent) : null;
};

/** Faut-il un bouton « Autoriser la secousse » ? */
export const needsMotionPermission = () => !!permissionFn() && store.get().motion !== 'granted';

export async function requestMotion(): Promise<boolean> {
  const fn = permissionFn();
  if (!fn) return store.get().motion === 'granted';
  try {
    const res = await fn();
    store.set({ motion: res === 'granted' ? 'granted' : 'denied' });
    return res === 'granted';
  } catch {
    store.set({ motion: 'denied' });
    return false;
  }
}

// Le premier relevé du capteur confirme qu'il fonctionne.
if (typeof window !== 'undefined' && typeof DeviceMotionEvent !== 'undefined') {
  const probe = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity;
    if (a && (a.x !== null || a.y !== null || a.z !== null)) {
      if (store.get().motion !== 'granted') store.set({ motion: 'granted' });
      window.removeEventListener('devicemotion', probe);
    }
  };
  window.addEventListener('devicemotion', probe);
}

const THRESHOLD = 15; // m/s², accélération totale
const WINDOW_MS = 350;

/** Appelle `onShake` une fois quand le téléphone est secoué (tant que `active`). */
export function useShake(active: boolean, onShake: () => void) {
  const cb = useRef(onShake);
  cb.current = onShake;
  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    let hits: number[] = [];
    let done = false;
    const handler = (e: DeviceMotionEvent) => {
      if (done) return;
      const g = e.accelerationIncludingGravity;
      const a = e.acceleration;
      let mag = 0;
      if (g && g.x !== null && g.y !== null && g.z !== null) mag = Math.hypot(g.x, g.y, g.z);
      else if (a && a.x !== null && a.y !== null && a.z !== null) mag = Math.hypot(a.x, a.y, a.z) + 9.81;
      if (mag < THRESHOLD) return;
      const now = performance.now();
      hits = hits.filter((t) => now - t < WINDOW_MS);
      hits.push(now);
      if (hits.length >= 2) {
        done = true;
        try { navigator.vibrate?.(60); } catch { /* pas de vibration */ }
        cb.current();
      }
    };
    window.addEventListener('devicemotion', handler);
    return () => window.removeEventListener('devicemotion', handler);
  }, [active]);
}
