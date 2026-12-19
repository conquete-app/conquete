// Mettre Conquête en ligne depuis cet ordinateur, sans compte ni hébergeur :
// construit le jeu, le lance, puis ouvre un tunnel Cloudflare gratuit (lien https://….trycloudflare.com)
// à envoyer à ses amis. L'ordinateur doit rester allumé pendant la partie.
// Usage : npm run en-ligne        (Ctrl + C pour arrêter)
import { execFileSync, execSync, spawn } from 'node:child_process';
import dns from 'node:dns';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, 'node_modules', '.cache', 'cloudflared');
const EXE = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
const tty = process.stdout.isTTY;
const bold = (s) => (tty ? `\x1b[1m${s}\x1b[22m` : s);
const link = (s) => (tty ? `\x1b[1;36m${s}\x1b[22;39m` : s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const children = [];

function stopAll(code = 0) {
  for (const c of children) {
    try { c.kill(); } catch { /* déjà arrêté */ }
  }
  process.exit(code);
}
process.on('SIGINT', () => { console.log('\n  Conquête est arrêté : le lien ne marche plus.\n'); stopAll(0); });
process.on('SIGTERM', () => stopAll(0));

function fail(message) {
  console.error(`\n  ${message}\n`);
  stopAll(1);
}

function onPath(cmd) {
  try {
    execFileSync(process.platform === 'win32' ? 'where' : 'which', [cmd], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** cloudflared : celui de l'ordinateur s'il existe, sinon le binaire officiel, téléchargé une seule fois. */
async function cloudflared() {
  if (onPath('cloudflared')) return 'cloudflared';
  const bin = path.join(CACHE, EXE);
  if (fs.existsSync(bin)) return bin;
  const arch = { arm64: 'arm64', x64: 'amd64' }[process.arch];
  const name =
    process.platform === 'darwin' ? `cloudflared-darwin-${arch}.tgz`
    : process.platform === 'win32' ? `cloudflared-windows-${arch}.exe`
    : `cloudflared-linux-${arch}`;
  if (!arch) fail(`Ce processeur (${process.arch}) n'est pas pris en charge par cloudflared.`);
  console.log('  Téléchargement de cloudflared, l\'outil gratuit de Cloudflare (une seule fois)…');
  const res = await fetch(`https://github.com/cloudflare/cloudflared/releases/latest/download/${name}`);
  if (!res.ok) fail(`Téléchargement de cloudflared impossible (erreur ${res.status}). Vérifie la connexion Internet.`);
  fs.mkdirSync(CACHE, { recursive: true });
  const data = Buffer.from(await res.arrayBuffer());
  if (name.endsWith('.tgz')) {
    const archive = path.join(CACHE, name);
    fs.writeFileSync(archive, data);
    execFileSync('tar', ['-xzf', archive, '-C', CACHE]);
    fs.rmSync(archive);
  } else {
    fs.writeFileSync(bin, data);
  }
  fs.chmodSync(bin, 0o755);
  return bin;
}

/** Lance le serveur de production (port 3000 ou le suivant libre) et renvoie son port. */
function startServer() {
  const env = { ...process.env };
  delete env.PORT;
  const server = spawn(process.execPath, [path.join(ROOT, 'dist', 'server', 'index.js')], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(server);
  server.stderr.on('data', (d) => process.stderr.write(d));
  return new Promise((resolve) => {
    let out = '';
    const timer = setTimeout(() => fail('Le serveur du jeu ne démarre pas.'), 20_000);
    server.stdout.on('data', (d) => {
      out += d;
      const m = out.match(/écoute sur le port (\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve(Number(m[1]));
      }
    });
    server.on('exit', (code) => fail(`Le serveur du jeu s'est arrêté (code ${code}).`));
  });
}

/** Ouvre le tunnel et renvoie l'adresse publique. */
function openTunnel(bin, port) {
  const tunnel = spawn(bin, ['tunnel', '--no-autoupdate', '--url', `http://localhost:${port}`], { stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(tunnel);
  return new Promise((resolve) => {
    let log = '';
    let found = false;
    const timer = setTimeout(() => fail(`Cloudflare ne répond pas. Réessaie dans un moment.\n\n${log.slice(-800)}`), 60_000);
    const read = (d) => {
      log += d;
      const m = !found && log.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
      if (m) {
        found = true;
        clearTimeout(timer);
        resolve(m[0]);
      }
    };
    tunnel.stdout.on('data', read);
    tunnel.stderr.on('data', read);
    tunnel.on('exit', (code) => fail(`Le lien public s'est fermé (code ${code}).${found ? '' : `\n\n${log.slice(-800)}`}`));
  });
}

/** Attend que le lien réponde vraiment (le nom met quelques secondes à exister). */
async function waitUntilLive(url) {
  const host = new URL(url).hostname;
  const resolver = new dns.promises.Resolver();
  resolver.setServers(['1.1.1.1', '8.8.8.8']);
  const until = Date.now() + 60_000;
  while (Date.now() < until) {
    try {
      await resolver.resolve4(host);
      break;
    } catch {
      await sleep(1000);
    }
  }
  while (Date.now() < until) {
    try {
      const res = await fetch(`${url}/healthz`, { signal: AbortSignal.timeout(5000) });
      if (res.ok) return true;
    } catch {
      // Pas encore prêt.
    }
    await sleep(1500);
  }
  return false;
}

console.log(`\n  ${bold('Mise en ligne de Conquête')}\n`);
console.log('  Préparation du jeu…');
try {
  execSync('npm run build', { cwd: ROOT, stdio: 'pipe' });
} catch (err) {
  fail(`La construction du jeu a échoué :\n${err.stdout ?? ''}${err.stderr ?? ''}`);
}
const port = await startServer();
const bin = await cloudflared();
console.log('  Ouverture du lien public…');
const url = await openTunnel(bin, port);
if (process.platform === 'darwin') {
  // Empêche la mise en veille tant que le jeu est en ligne (l'écran peut s'éteindre).
  spawn('caffeinate', ['-ims', '-w', String(process.pid)], { stdio: 'ignore' }).on('error', () => {});
}
console.log('  Vérification du lien…');
const live = await waitUntilLive(url);
let copied = false;
if (process.platform === 'darwin') {
  try {
    execFileSync('pbcopy', [], { input: url });
    copied = true;
  } catch {
    // Pas de presse-papiers.
  }
}
console.log(
  [
    '',
    `  ${bold('CONQUÊTE est en ligne !')}`,
    '',
    `  Envoie ce lien à tes amis :  ${link(url)}${copied ? '  (déjà copié)' : ''}`,
    '',
    '  Ils l\'ouvrent dans Safari sur leur iPhone, depuis n\'importe où. Toi aussi, joue avec ce lien.',
    live ? '' : '  (Le lien met parfois une minute à répondre : patiente un peu s\'il ne s\'ouvre pas tout de suite.)\n',
    '  Laisse cette fenêtre ouverte et l\'ordinateur allumé (et branché) pendant la partie.',
    '  Pour arrêter : Ctrl + C. Le lien change à chaque lancement.',
    '',
  ].join('\n'),
);
