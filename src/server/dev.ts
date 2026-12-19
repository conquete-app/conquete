// Lancement en local (npm run dev) : un seul serveur, une seule adresse.
// Vite (application rechargée à chaud à chaque modification) est branché directement dans le serveur de jeu,
// qui écoute sur le port 5173, ou le suivant libre si un autre programme l'occupe.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { createGameServer } from './app';
import { devSession, failLaunch, openBrowser, printReady, startListening } from './launch';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_PORT = 5173;

async function main() {
  const { app, server } = createGameServer({ dev: true });
  const vite = await createViteServer({
    root: ROOT,
    appType: 'spa',
    server: { middlewareMode: true, hmr: { server } },
  });
  app.use(vite.middlewares);

  const fromEnv = process.env.PORT;
  const session = devSession(ROOT);
  const wanted = Number(fromEnv) || DEFAULT_PORT;
  const port = await startListening(server, {
    port: Number(fromEnv) || session.port || DEFAULT_PORT,
    strict: !!fromEnv,
    // Après une modification du code, garder la même adresse : l'ancien processus libère le port.
    waitMs: session.restarted ? 3000 : 0,
  });
  session.save(port);
  printReady(port, { wanted, restarted: session.restarted });

  const wantsBrowser =
    !session.restarted && process.stdout.isTTY && !process.env.CI && process.env.BROWSER !== 'none' && !process.argv.includes('--no-open');
  if (wantsBrowser) openBrowser(`http://localhost:${port}`);
}

main().catch(failLaunch);
