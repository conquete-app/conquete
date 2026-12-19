// Test d'intégration : vrai serveur, vrais clients Socket.IO.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { io, type Socket } from 'socket.io-client';
import type { Ack, RoomView } from '../src/shared/types';

const PORT = 3999;
let proc: ChildProcess;

beforeAll(async () => {
  proc = spawn(process.execPath, ['--import', 'tsx', 'src/server/index.ts'], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Le serveur ne démarre pas')), 15000);
    proc.stdout!.on('data', (d) => { if (String(d).includes('écoute')) { clearTimeout(t); resolve(); } });
    proc.stderr!.on('data', (d) => process.stderr.write(d));
  });
}, 20000);

afterAll(() => {
  proc?.kill();
});

class Client {
  socket: Socket;
  view: RoomView | null = null;
  emojis: string[] = [];
  constructor(public clientId: string) {
    this.socket = io(`http://localhost:${PORT}`, { transports: ['websocket'], forceNew: true });
    this.socket.on('room', (v: RoomView) => { this.view = v; });
    this.socket.on('emoji', (e: { emoji: string }) => this.emojis.push(e.emoji));
  }
  emit<T = unknown>(event: string, payload: object = {}): Promise<Ack<T>> {
    return new Promise((resolve) => this.socket.emit(event, payload, resolve));
  }
  async hello() { await new Promise<void>((r) => (this.socket.connected ? r() : this.socket.once('connect', () => r()))); return this.emit('hello', { clientId: this.clientId }); }
  act(type: string, p: object = {}) { return this.emit('game:action', { type, ...p }); }
  close() { this.socket.close(); }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(fn: () => boolean, ms = 3000) {
  const t0 = Date.now();
  while (!fn()) { if (Date.now() - t0 > ms) throw new Error('délai dépassé'); await wait(20); }
}

describe('serveur', () => {
  it('salon, dirigeants, lancement, actions, reconnexion', async () => {
    const a = new Client('client-aaaa-0001');
    const b = new Client('client-bbbb-0002');
    const c = new Client('client-cccc-0003');
    expect((await a.hello()).ok).toBe(true);
    await b.hello();
    await c.hello();

    const created = await a.emit<{ code: string }>('room:create', { name: 'Alice' });
    expect(created.ok).toBe(true);
    const code = (created as { data: { code: string } }).data.code;
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);

    expect((await b.emit('room:join', { code: 'ZZZZZZ', name: 'Bob' })).ok).toBe(false);
    expect((await b.emit('room:join', { code: code.toLowerCase(), name: 'Bob' })).ok).toBe(true);
    expect((await c.emit('room:join', { code, name: 'alice' })).ok).toBe(false); // pseudo déjà pris
    expect((await c.emit('room:join', { code, name: 'Chloé' })).ok).toBe(true);
    await until(() => a.view?.members.length === 3);

    expect((await a.emit('lobby:pick', { leader: 'de' })).ok).toBe(true);
    expect((await b.emit('lobby:pick', { leader: 'de' })).ok).toBe(false); // premier arrivé, premier servi
    expect((await b.emit('lobby:pick', { leader: 'su' })).ok).toBe(true);
    expect((await b.emit('lobby:start')).ok).toBe(false); // seul le créateur lance
    expect((await a.emit('lobby:start')).ok).toBe(true); // Chloé sans dirigeant : spectatrice
    await until(() => !!b.view?.game);
    const g = b.view!.game!;
    expect(Object.keys(g.players).sort()).toEqual(['de', 'su']);
    expect(g.phase).toBe('turn');

    // Spectatrice : ne peut pas jouer.
    expect((await c.act('buy', { inf: 1 })).ok).toBe(false);

    // Achat pendant le tour de l'autre, puis passer les tours.
    expect((await b.act('buy', { inf: 2 })).ok).toBe(true);
    const first = g.current === 'de' ? a : b;
    const second = first === a ? b : a;
    expect((await second.act('pass')).ok).toBe(false);
    expect((await first.act('pass')).ok).toBe(true);
    expect((await second.act('pass')).ok).toBe(true);
    await until(() => a.view?.game?.phase === 'placement');
    expect(a.view!.game!.players.su!.money).toBe(300);

    // Émojis : limités à un toutes les 2 secondes.
    expect((await a.emit('emoji', { emoji: '💣' })).ok).toBe(true);
    expect((await a.emit('emoji', { emoji: '😂' })).ok).toBe(false);
    await until(() => b.emojis.includes('💣'));

    // Pause pour tous, reprise par n'importe qui.
    expect((await c.act('pause')).ok).toBe(true);
    await until(() => !!b.view?.game?.pause);
    expect((await b.act('resume')).ok).toBe(true);

    // Reconnexion : Bob recharge la page (nouveau socket, même identifiant).
    b.close();
    await until(() => a.view?.game?.players.su?.connected === false);
    const b2 = new Client('client-bbbb-0002');
    await b2.hello();
    expect((await b2.emit('room:rejoin', { code })).ok).toBe(true);
    await until(() => a.view?.game?.players.su?.connected === true);

    // Reprise de place par le pseudo depuis un autre appareil.
    b2.close();
    await until(() => a.view?.game?.players.su?.connected === false);
    const b3 = new Client('client-bbbb-other');
    await b3.hello();
    expect((await b3.emit('room:join', { code, name: 'BOB' })).ok).toBe(true);
    await until(() => a.view?.game?.players.su?.connected === true);

    // Reddition de Bob : Alice gagne, revanche → retour au salon.
    expect((await b3.act('surrender')).ok).toBe(true);
    await until(() => a.view?.game?.phase === 'over');
    expect(a.view!.game!.winner).toBe('de');
    expect((await a.act('rematch')).ok).toBe(true);
    await until(() => a.view?.phase === 'lobby');
    expect(a.view!.members.find((m) => m.name === 'Alice')!.leader).toBe('de');

    a.close(); b3.close(); c.close();
  }, 20000);
});
