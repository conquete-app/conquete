// Connexion au serveur (Socket.IO). Le client n'envoie que des intentions.
import { io } from 'socket.io-client';
import type { Ack, RoomView } from '../shared/types';
import { EMOJI_SHOW_MS } from '../shared/constants';
import { flash, read, store, write } from './store';

const ROOM_KEY = 'conquete.room';
const ID_KEY = 'conquete.clientId';

function makeId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export const clientId = (() => {
  let id = read(ID_KEY);
  if (!id || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
    id = makeId();
    write(ID_KEY, id);
  }
  return id;
})();

const socket = io({ transports: ['websocket', 'polling'], reconnectionDelayMax: 3000 });

export function emit<T = unknown>(event: string, payload: object = {}): Promise<Ack<T>> {
  return new Promise((resolve) => {
    if (!socket.connected) {
      resolve({ ok: false, error: 'Pas de connexion au serveur.' });
      return;
    }
    socket.timeout(8000).emit(event, payload, (err: unknown, res: Ack<T>) => {
      resolve(err ? { ok: false, error: 'Le serveur ne répond pas.' } : res);
    });
  });
}

/** Action de jeu ; en cas de refus, le message du serveur s'affiche. */
export async function act(type: string, payload: object = {}, quiet = false): Promise<boolean> {
  // « type » en dernier : il ne doit jamais être écrasé par un champ de l'action.
  const res = await emit('game:action', { ...payload, type });
  if (!res.ok && !quiet) flash(res.error);
  return res.ok;
}

export function rememberRoom(code: string | null) {
  write(ROOM_KEY, code);
}

socket.on('connect', async () => {
  store.set({ connected: true, everConnected: true });
  await emit('hello', { clientId });
  const code = read(ROOM_KEY);
  if (code) {
    const res = await emit('room:rejoin', { code });
    if (!res.ok) {
      rememberRoom(null);
      store.set({ room: null });
    }
  }
});

socket.on('disconnect', () => {
  store.set({ connected: false });
});

socket.on('room', (view: RoomView) => {
  store.set({ room: view, clockOffset: Date.now() - view.serverNow });
  rememberRoom(view.code);
});

let emojiKey = 0;
socket.on('emoji', (e: { from: string; emoji: string }) => {
  const ev = { key: ++emojiKey, from: e.from, emoji: e.emoji };
  store.set({ emojis: [...store.get().emojis, ev] });
  setTimeout(() => {
    store.set({ emojis: store.get().emojis.filter((x) => x.key !== ev.key) });
  }, EMOJI_SHOW_MS + 100);
  window.dispatchEvent(new CustomEvent('conquete:emoji'));
});

export async function leaveRoom() {
  await emit('room:leave');
  rememberRoom(null);
  store.set({ room: null, screen: 'home' });
}
