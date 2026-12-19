// Cœur du serveur de Conquête : application Express, Socket.IO et gestion des parties en temps réel.
// Utilisé par les deux points d'entrée : index.ts (production) et dev.ts (npm run dev).
import http from 'node:http';
import express from 'express';
import { Server, type Socket } from 'socket.io';
import type { Ack, LeaderId } from '../shared/types';
import { RoomRegistry, cleanName, normalizeCode, type Member, type Room } from './rooms';

type Handler = (payload: Record<string, unknown>, ack: (a: Ack<unknown>) => void) => void;

export function createGameServer(opts: { dev?: boolean } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.get('/healthz', (_req, res) => {
    res.type('text').send('ok');
  });

  const server = http.createServer(app);
  const io = new Server(server, {
    pingInterval: 10_000,
    pingTimeout: 8_000,
    maxHttpBufferSize: 64 * 1024,
    // En développement, Vite reçoit aussi des connexions WebSocket (rechargement à chaud) sur ce serveur :
    // Socket.IO ne doit pas couper celles qui ne sont pas pour lui.
    destroyUpgrade: !opts.dev,
  });
  const registry = new RoomRegistry(io);

  io.on('connection', (socket: Socket) => {
    let clientId = '';
    let room: Room | null = null;
    let member: Member | null = null;

    const on = (event: string, fn: Handler) => {
      socket.on(event, (payload: unknown, ack: unknown) => {
        const reply = typeof ack === 'function' ? (ack as (a: Ack<unknown>) => void) : () => {};
        try {
          fn((payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>, reply);
        } catch (err) {
          console.error('[socket]', event, err);
          reply({ ok: false, error: 'Erreur inattendue.' });
        }
      });
    };

    const leaveCurrent = () => {
      if (room && member) {
        room.detach(member, socket.id);
        socket.leave(room.code);
        room.broadcast();
      }
      room = null;
      member = null;
    };

    const enter = (r: Room, m: Member) => {
      if (room && member && (room !== r || member !== m)) leaveCurrent();
      room = r;
      member = m;
      socket.join(r.code);
      r.attach(m, socket.id);
      r.broadcast();
    };

    on('hello', (p, ack) => {
      const id = String(p.clientId ?? '');
      if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return ack({ ok: false, error: 'Identifiant invalide.' });
      clientId = id;
      ack({ ok: true });
    });

    on('room:create', (p, ack) => {
      if (!clientId) return ack({ ok: false, error: 'Connexion pas prête.' });
      const name = cleanName(p.name);
      if (!name) return ack({ ok: false, error: 'Choisis un pseudo.' });
      const r = registry.create();
      const m = r.addMember(clientId, name);
      enter(r, m);
      ack({ ok: true, data: { code: r.code } });
    });

    on('room:join', (p, ack) => {
      if (!clientId) return ack({ ok: false, error: 'Connexion pas prête.' });
      const name = cleanName(p.name);
      if (!name) return ack({ ok: false, error: 'Choisis un pseudo.' });
      const code = normalizeCode(p.code);
      const r = registry.get(code);
      if (!r) return ack({ ok: false, error: 'Aucune partie avec ce code.' });
      const res = registry.join(r, clientId, name);
      if ('error' in res) return ack({ ok: false, error: res.error });
      enter(r, res.member);
      ack({ ok: true, data: { code: r.code } });
    });

    on('room:rejoin', (p, ack) => {
      if (!clientId) return ack({ ok: false, error: 'Connexion pas prête.' });
      const r = registry.get(String(p.code ?? ''));
      const m = r?.memberByClient(clientId);
      if (!r || !m) return ack({ ok: false, error: 'Cette partie n\'existe plus.' });
      enter(r, m);
      ack({ ok: true, data: { code: r.code } });
    });

    on('room:leave', (_p, ack) => {
      if (room && member) {
        const r = room, m = member;
        leaveCurrent();
        if (!r.game) {
          r.removeMember(m);
          if (r.members.length === 0) registry.delete(r);
          else r.broadcast();
        }
      }
      ack({ ok: true });
    });

    on('lobby:pick', (p, ack) => {
      if (!room || !member) return ack({ ok: false, error: 'Tu n\'es dans aucun salon.' });
      const res = room.pickLeader(member, (p.leader ?? null) as LeaderId | null);
      if (res.ok) room.broadcast();
      ack(res);
    });

    on('lobby:start', (_p, ack) => {
      if (!room || !member) return ack({ ok: false, error: 'Tu n\'es dans aucun salon.' });
      const res = room.start(member);
      if (res.ok) room.broadcast();
      ack(res);
    });

    on('game:action', (p, ack) => {
      if (!room || !member) return ack({ ok: false, error: 'Tu n\'es dans aucun salon.' });
      const res = room.action(member, String(p.type ?? ''), p);
      if (res.ok) room.broadcast();
      ack(res);
    });

    on('emoji', (p, ack) => {
      if (!room || !member) return ack({ ok: false, error: 'Tu n\'es dans aucun salon.' });
      ack(room.emoji(member, String(p.emoji ?? '')));
    });

    socket.on('disconnect', () => {
      if (room && member) {
        room.detach(member, socket.id);
        room.broadcast();
      }
    });
  });

  return { app, server, io };
}
