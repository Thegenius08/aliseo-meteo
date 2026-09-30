import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'))

// Timbro build visibile nel footer: identifica la build in esecuzione
// (debug "che build hai?" via screenshot, senza aprire la console).
const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const buildId =
  `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
  `-${pad(now.getHours())}${pad(now.getMinutes())}`;

// https://vite.dev/config/
export default defineConfig({
  // Base relativa: la build funziona anche in sottocartelle e l'Add to Home
  // di Safari trova manifest, icone, sw.js e asset senza 404.
  base: './',
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_ID__: JSON.stringify(buildId),
  },
  build: {
    // React in un chunk vendor stabile: sopravvive ai deploy tra una
    // versione e l'altra (gli hash degli altri chunk cambiano comunque).
    // Forma funzione: richiesta da Rolldown (Vite 8), valida anche su Rollup.
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('node_modules/react/') ||
            id.includes('node_modules/react-dom/') ||
            id.includes('node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
})
