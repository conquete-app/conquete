// Gestion des salons : membres, connexions, partie en cours, chronos.
import { randomInt, randomUUID } from 'node:crypto';
import type { Server } from 'socket.io';
import type { Ack, BuyType, GameState, LeaderId, RoomView } from '../shared/types';
import {
  CODE_ALPHABET, CODE_LENGTH, EMOJIS, EMOJI_COOLDOWN_MS, LEADER_IDS, LEADERS, MAX_PLAYERS, MIN_PLAYERS, ROOM_IDLE_MS,
} from '../shared/constants';
import * as E from '../shared/engine';

export interface Member {
  id: string;
  clientId: string;
  name: string;
  leader: LeaderId | null;
  sockets: Set<string>;
  lastEmojiAt: number;
}

const rng = () => randomInt(0, 2 ** 32) / 2 ** 32;
const ctx = () => ({ now: Date.now(), rng });

export function cleanName(raw: unknown): string {
  const s = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  return s;
}

export function normalizeCode(raw: unknown): string {
  return String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
}

const sameName = (a: string, b: string) => a.localeCompare(b, 'fr', { sensitivity: 'base' }) === 0;

export class Room {
  members: Member[] = [];
  hostId = '';
  game: GameState | null = null;
  lastActivity = Date.now();
  private timer: NodeJS.Timeout | null = null;

  constructor(public code: string, private io: Server) {}

  get connectedCount() {
    return this.members.filter((m) => m.sockets.size > 0).length;
  }

  memberByClient(clientId: string) {
    return this.members.find((m) => m.clientId === clientId) ?? null;
  }

  effectiveHostId(): string {
    const host = this.members.find((m) => m.id === this.hostId);
    if (host && host.sockets.size > 0) return host.id;
    return this.members.find((m) => m.sockets.size > 0)?.id ?? this.hostId;
  }

  view(memberId: string): RoomView {
    const host = this.effectiveHostId();
    return {
      code: this.code,
      phase: this.game ? 'game' : 'lobby',
      members: this.members.map((m) => ({
        id: m.id, name: m.name, leader: m.leader, connected: m.sockets.size > 0, isHost: m.id === host,
      })),
      game: this.game,
      you: memberId,
      serverNow: Date.now(),
    };
  }

  broadcast() {
    for (const m of this.members) {
      for (const sid of m.sockets) this.io.to(sid).emit('room', this.view(m.id));
    }
  }

  /** Programme le prochain événement chronométré de la partie. */
  schedule() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (!this.game) return;
    const ms = E.nextDeadline(this.game, Date.now());
    if (ms === null) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.game) return;
      try {
        if (E.tick(this.game, ctx())) this.broadcast();
      } catch (err) {
        console.error('[tick]', this.code, err);
      }
      this.schedule();
    }, Math.min(ms + 15, 2 ** 31 - 1));
  }

  dispose() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  touch() {
    this.lastActivity = Date.now();
  }

  addMember(clientId: string, name: string): Member {
    const m: Member = { id: randomUUID().slice(0, 8), clientId, name, leader: null, sockets: new Set(), lastEmojiAt: 0 };
    this.members.push(m);
    if (!this.hostId) this.hostId = m.id;
    return m;
  }

  attach(m: Member, socketId: string) {
    m.sockets.add(socketId);
    this.touch();
    if (this.game && m.leader && this.game.players[m.leader]) {
      E.setConnected(this.game, m.leader, true, ctx());
      this.schedule();
    }
  }

  detach(m: Member, socketId: string) {
    m.sockets.delete(socketId);
    this.touch();
    if (m.sockets.size === 0 && this.game && m.leader && this.game.players[m.leader]) {
      E.setConnected(this.game, m.leader, false, ctx());
      this.schedule();
    }
  }

  removeMember(m: Member) {
    this.members = this.members.filter((x) => x !== m);
    if (this.hostId === m.id) this.hostId = this.members[0]?.id ?? '';
  }

  pickLeader(m: Member, leader: LeaderId | null): Ack {
    if (this.game) return { ok: false, error: 'La partie a déjà commencé.' };
    if (leader !== null && !LEADER_IDS.includes(leader)) return { ok: false, error: 'Dirigeant inconnu.' };
    if (leader && this.members.some((x) => x !== m && x.leader === leader)) {
      return { ok: false, error: `${LEADERS[leader].leader} est déjà pris.` };
    }
    m.leader = leader;
    return { ok: true };
  }

  start(m: Member): Ack {
    if (this.game) return { ok: false, error: 'La partie a déjà commencé.' };
    if (this.effectiveHostId() !== m.id) return { ok: false, error: 'Seul le créateur peut lancer la partie.' };
    const players = this.members.filter((x) => x.leader);
    if (players.length < MIN_PLAYERS) return { ok: false, error: 'Il faut au moins 2 joueurs avec un dirigeant.' };
    if (players.length > MAX_PLAYERS) return { ok: false, error: '4 joueurs au maximum.' };
    this.game = E.createGame(
      players.map((x) => ({ leader: x.leader!, memberId: x.id, name: x.name, connected: x.sockets.size > 0 })),
      ctx(),
    );
    this.schedule();
    return { ok: true };
  }

  rematch(): Ack {
    if (!this.game || this.game.phase !== 'over') return { ok: false, error: "La partie n'est pas terminée." };
    this.game = null;
    this.schedule();
    return { ok: true };
  }

  emoji(m: Member, emoji: string): Ack {
    if (!(EMOJIS as readonly string[]).includes(emoji)) return { ok: false, error: 'Émoji inconnu.' };
    const now = Date.now();
    if (now - m.lastEmojiAt < EMOJI_COOLDOWN_MS) return { ok: false, error: 'Doucement !' };
    m.lastEmojiAt = now;
    for (const x of this.members) for (const sid of x.sockets) this.io.to(sid).emit('emoji', { from: m.id, emoji, at: now });
    return { ok: true };
  }

  /** Exécute une action de jeu au nom du membre. */
  action(m: Member, type: string, p: Record<string, unknown>): Ack {
    const g = this.game;
    if (!g) return { ok: false, error: "La partie n'a pas commencé." };
    if (type === 'rematch') return this.rematch();
    const leader = m.leader && g.players[m.leader] ? m.leader : null;
    const c = ctx();
    try {
      if (type === 'pause') {
        E.pause(g, m.name, c);
      } else if (type === 'resume') {
        E.resume(g, c);
      } else {
        if (!leader) return { ok: false, error: 'Tu regardes la partie : tu ne peux pas jouer.' };
        switch (type) {
          case 'buy': E.buy(g, leader, p as never, c); break;
          case 'place': E.place(g, leader, p.unit as BuyType, String(p.to), Number(p.count), c); break;
          case 'ready': E.ready(g, leader, c); break;
          case 'move': E.move(g, leader, String(p.from), String(p.to), p as never, c); break;
          case 'attack': E.attack(g, leader, String(p.from), String(p.to), p as never, c); break;
          case 'naval': E.navalAttack(g, leader, String(p.ship), String(p.target), c); break;
          case 'shake': E.shake(g, leader, c); break;
          case 'continue': E.continueCombat(g, leader, c); break;
          case 'advance': E.advance(g, leader, p as never, c); break;
          case 'pass': E.pass(g, leader, c); break;
          case 'surrender': E.surrender(g, leader, c); break;
          default: return { ok: false, error: 'Action inconnue.' };
        }
      }
    } catch (err) {
      if (err instanceof E.GameError) return { ok: false, error: err.message };
      console.error('[action]', this.code, type, err);
      return { ok: false, error: 'Erreur inattendue.' };
    }
    this.touch();
    this.schedule();
    return { ok: true };
  }
}

export class RoomRegistry {
  rooms = new Map<string, Room>();

  constructor(private io: Server) {
    setInterval(() => this.sweep(), 60_000).unref();
  }

  newCode(): string {
    for (let attempt = 0; attempt < 1000; attempt++) {
      let code = '';
      for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('Plus de codes disponibles');
  }

  create(): Room {
    const room = new Room(this.newCode(), this.io);
    this.rooms.set(room.code, room);
    return room;
  }

  get(code: string) {
    return this.rooms.get(normalizeCode(code)) ?? null;
  }

  delete(room: Room) {
    room.dispose();
    this.rooms.delete(room.code);
  }

  /** Supprime les salons sans joueur connecté depuis 30 minutes. */
  sweep(now = Date.now()) {
    for (const room of this.rooms.values()) {
      if (room.members.length === 0 || (room.connectedCount === 0 && now - room.lastActivity > ROOM_IDLE_MS)) {
        this.delete(room);
      }
    }
  }

  /** Rejoindre : membre existant, nouveau membre au salon, ou reprise d'une place par le pseudo. */
  join(room: Room, clientId: string, name: string): { member: Member } | { error: string } {
    const existing = room.memberByClient(clientId);
    if (existing) {
      if (name) existing.name = name;
      return { member: existing };
    }
    if (!room.game) {
      if (room.members.length >= MAX_PLAYERS) return { error: 'Ce salon est complet (4 joueurs).' };
      if (room.members.some((m) => sameName(m.name, name))) return { error: 'Ce pseudo est déjà pris dans ce salon.' };
      return { member: room.addMember(clientId, name) };
    }
    const free = room.members.find((m) => m.sockets.size === 0 && sameName(m.name, name));
    if (free) {
      free.clientId = clientId;
      return { member: free };
    }
    return { error: 'La partie a déjà commencé. Pour reprendre ta place, utilise le même pseudo.' };
  }
}
