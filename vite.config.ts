import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En local, `npm run dev` branche Vite directement dans le serveur de jeu (src/server/dev.ts) :
// une seule adresse pour l'application et les parties, donc pas de réglage `server` ici.
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist/client',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
  },
});
