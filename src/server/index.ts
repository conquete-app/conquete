// Serveur de Conquête en production (npm start) : sert l'application construite et les parties en temps réel.
// Port : variable PORT si elle existe (hébergeur), sinon 3000 ou le suivant libre.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createGameServer } from './app';
import { failLaunch, printReady, startListening } from './launch';

const here = path.dirname(fileURLToPath(import.meta.url));
// En production, ce fichier est dans dist/server ; le client est dans dist/client.
const CLIENT_DIR = [path.resolve(here, '../client'), path.resolve(here, '../../dist/client')].find((d) =>
  fs.existsSync(path.join(d, 'index.html')),
);

async function main() {
  const { app, server } = createGameServer();

  if (CLIENT_DIR) {
    app.use(
      express.static(CLIENT_DIR, {
        index: false,
        setHeaders(res, file) {
          if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          else res.setHeader('Cache-Control', 'no-cache');
        },
      }),
    );
    app.get(/.*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(CLIENT_DIR, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res
        .type('text')
        .send('Conquête : le serveur tourne, mais l\'application n\'est pas construite. Lance « npm run build » puis « npm start », ou bien « npm run dev » pour jouer en local.');
    });
  }

  const fromEnv = process.env.PORT;
  const wanted = Number(fromEnv) || 3000;
  const port = await startListening(server, { port: wanted, strict: !!fromEnv });
  console.log(`Conquête écoute sur le port ${port}${CLIENT_DIR ? '' : ' (application non construite : npm run build)'}`);
  // En local (sans PORT imposé), dire quelle adresse ouvrir.
  if (!fromEnv) printReady(port, { wanted });
}

main().catch(failLaunch);
