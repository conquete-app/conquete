// Choix du port au lancement : un port déjà pris par un autre programme est évité,
// y compris quand il n'est pris qu'en IPv4 (sur Mac, on pourrait sinon s'installer à côté en IPv6).
import { afterEach, describe, expect, it } from 'vitest';
import http from 'node:http';
import net from 'node:net';
import { LaunchError, portInUse, startListening } from '../src/server/launch';

const opened: net.Server[] = [];

afterEach(async () => {
  await Promise.all(opened.splice(0).map((s) => new Promise((r) => s.close(() => r(null)))));
});

/** Un « autre programme » qui écoute sur ce port, seulement en IPv4, et répond « Introuvable ». */
function occupyIPv4(port: number) {
  return new Promise<void>((resolve, reject) => {
    const s = net.createServer((c) => {
      c.on('error', () => {}); // la sonde coupe la connexion aussitôt établie
      c.end('Introuvable');
    });
    s.once('error', reject);
    s.listen(port, '127.0.0.1', () => {
      opened.push(s);
      resolve();
    });
  });
}

/** Trois ports consécutifs libres. */
async function freeBase(): Promise<number> {
  for (;;) {
    const base = 40000 + Math.floor(Math.random() * 20000);
    const busy = await Promise.all([0, 1, 2].map((i) => portInUse(base + i)));
    if (!busy.some(Boolean)) return base;
  }
}

function gameServer() {
  const s = http.createServer((_req, res) => res.end('Conquête'));
  opened.push(s);
  return s;
}

describe('choix du port', () => {
  it('prend le port souhaité quand il est libre', async () => {
    const base = await freeBase();
    expect(await startListening(gameServer(), { port: base })).toBe(base);
  });

  it('évite un port pris seulement en IPv4 et prend le suivant', async () => {
    const base = await freeBase();
    await occupyIPv4(base);
    expect(await portInUse(base)).toBe(true);
    const port = await startListening(gameServer(), { port: base });
    expect(port).toBe(base + 1);
    const res = await fetch(`http://127.0.0.1:${port}/`);
    expect(await res.text()).toBe('Conquête');
  });

  it('port imposé par PORT mais déjà pris : erreur claire, pas de partage du port', async () => {
    const base = await freeBase();
    await occupyIPv4(base);
    await expect(startListening(gameServer(), { port: base, strict: true })).rejects.toBeInstanceOf(LaunchError);
  });
});
