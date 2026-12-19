// Démarrage du serveur : choix d'un port vraiment libre, adresses à ouvrir, ouverture du navigateur.
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type http from 'node:http';
import { spawn } from 'node:child_process';

/** Erreur de lancement à expliquer simplement (sans pile d'appels). */
export class LaunchError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Vrai si un programme accepte déjà des connexions sur ce port de la machine, en IPv4 ou en IPv6.
 * Tenter d'écouter ne suffit pas : sur Mac, un serveur peut s'installer en IPv6 sur un port déjà pris
 * en IPv4 par un autre programme, et le navigateur tombe alors au hasard sur l'un ou l'autre.
 */
export async function portInUse(port: number): Promise<boolean> {
  const probe = (host: string) =>
    new Promise<boolean>((resolve) => {
      const socket = net.connect({ host, port });
      const done = (busy: boolean) => {
        socket.destroy();
        resolve(busy);
      };
      socket.setTimeout(500, () => done(false));
      socket.once('connect', () => done(true));
      socket.on('error', () => done(false));
    });
  const [v4, v6] = await Promise.all([probe('127.0.0.1'), probe('::1')]);
  return v4 || v6;
}

function tryListen(server: http.Server, port: number): Promise<NodeJS.ErrnoException | null> {
  return new Promise((resolve) => {
    const onError = (err: NodeJS.ErrnoException) => {
      server.off('listening', onListening);
      resolve(err);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve(null);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port);
  });
}

export interface ListenOptions {
  /** Port souhaité. */
  port: number;
  /** Port imposé (variable PORT) : pas d'autre choix possible, erreur claire s'il est pris. */
  strict?: boolean;
  /** Nombre de ports essayés à partir du port souhaité. */
  attempts?: number;
  /** Attente maximale que le port souhaité se libère (relance après modification du code). */
  waitMs?: number;
}

/** Fait écouter le serveur sur le port souhaité, ou sur le suivant libre. Renvoie le port obtenu. */
export async function startListening(server: http.Server, opts: ListenOptions): Promise<number> {
  const { port, strict = false, attempts = 20, waitMs = 0 } = opts;
  if (strict) {
    const err = (await portInUse(port)) ? Object.assign(new Error(), { code: 'EADDRINUSE' }) : await tryListen(server, port);
    if (!err) return port;
    if (err.code === 'EADDRINUSE')
      throw new LaunchError(
        `Le port ${port} (choisi par la variable PORT) est déjà utilisé par un autre programme.\n` +
          '  Arrête ce programme, ou lance sans PORT : Conquête choisira tout seul un port libre.',
      );
    if (err.code === 'EACCES') throw new LaunchError(`Le port ${port} n'est pas autorisé sur cette machine : choisis un port au-dessus de 1024.`);
    throw err;
  }
  if (waitMs > 0) {
    const until = Date.now() + waitMs;
    while (Date.now() < until && (await portInUse(port))) await sleep(150);
  }
  for (let p = port; p < port + attempts && p <= 65535; p++) {
    if (await portInUse(p)) continue;
    const err = await tryListen(server, p);
    if (!err) return p;
    if (err.code !== 'EADDRINUSE' && err.code !== 'EACCES') throw err;
  }
  throw new LaunchError(
    `Aucun port libre entre ${port} et ${port + attempts - 1}.\n` +
      '  Ferme les autres programmes lancés depuis un terminal (ou redémarre l\'ordinateur), puis relance.',
  );
}

/** Adresses de cet ordinateur sur le réseau local (Wi-Fi), les plus probables en premier. */
export function lanAddresses(): string[] {
  const found: string[] = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) found.push(a.address);
    }
  }
  const rank = (ip: string) =>
    ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3;
  return [...new Set(found)].sort((a, b) => rank(a) - rank(b)).slice(0, 3);
}

/** Encadré affiché dans le terminal : où ouvrir le jeu. */
export function printReady(port: number, opts: { wanted: number; restarted?: boolean }): void {
  const tty = process.stdout.isTTY;
  const bold = (s: string) => (tty ? `\x1b[1m${s}\x1b[22m` : s);
  const link = (s: string) => (tty ? `\x1b[1;36m${s}\x1b[22;39m` : s);
  const lan = lanAddresses();
  const lines = [
    '',
    `  ${bold(opts.restarted ? 'CONQUÊTE a redémarré (code modifié).' : 'CONQUÊTE est lancé.')}`,
    '',
    `  Sur cet ordinateur :              ${link(`http://localhost:${port}`)}`,
  ];
  if (lan.length) lines.push(`  Sur un téléphone du même Wi-Fi :  ${lan.map((ip) => link(`http://${ip}:${port}`)).join('  ou  ')}`);
  if (port !== opts.wanted) {
    lines.push('', `  (Le port ${opts.wanted} est déjà utilisé par un autre programme : Conquête a pris le ${port}.)`);
  }
  lines.push('', '  Laisse cette fenêtre ouverte pendant la partie. Pour arrêter : Ctrl + C.', '');
  console.log(lines.join('\n'));
}

/** Ouvre l'adresse dans le navigateur par défaut (sans rien bloquer si ça échoue). */
export function openBrowser(url: string): void {
  const [cmd, args] =
    process.platform === 'darwin' ? ['open', [url]] : process.platform === 'win32' ? ['explorer.exe', [url]] : ['xdg-open', [url]];
  try {
    const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
    child.on('error', () => {});
    child.unref();
  } catch {
    // Pas de navigateur : l'adresse est affichée dans le terminal.
  }
}

/**
 * Mémorise le port entre deux relances automatiques de `npm run dev` (après une modification du code),
 * pour garder la même adresse et ne pas rouvrir le navigateur à chaque fois.
 */
export function devSession(root: string) {
  const file = path.join(root, 'node_modules', '.cache', 'conquete-dev.json');
  let saved: { ppid?: number; port?: number } = {};
  try {
    saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    // Premier lancement.
  }
  const restarted = saved.ppid === process.ppid && typeof saved.port === 'number';
  return {
    restarted,
    port: restarted ? saved.port : undefined,
    save(port: number) {
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify({ ppid: process.ppid, port }));
      } catch {
        // Sans importance : on rouvrira simplement le navigateur à la prochaine relance.
      }
    },
  };
}

/** Message d'erreur de lancement, puis arrêt. */
export function failLaunch(err: unknown): never {
  if (err instanceof LaunchError) console.error(`\n  ${err.message}\n`);
  else console.error(err);
  process.exit(1);
}
