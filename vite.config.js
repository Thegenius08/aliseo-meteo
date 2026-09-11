import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'fs'

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'))

// https://vite.dev/config/
// LEGACY (High Sierra / Xcode 10.1 / iOS 12.1 / Node 14):
// - base './' obbligatoria per Cordova file://
// - target es2015 + cssTarget ios12: esbuild transpila ?. / ?? / async-await
//   (Safari iOS 12 non li supporta nativamente) senza toccare il codice React.
export default defineConfig({
  // Base relativa: la build funziona anche in sottocartelle e l'Add to Home
  // di Safari trova manifest, icone, sw.js e asset senza 404.
  // Obbligatoria per Cordova (file://): niente path assoluti /assets/...
  base: './',
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    target: 'es2015',
    cssTarget: 'ios12',
    minify: 'esbuild',
    chunkSizeWarningLimit: 1200,
    assetsInlineLimit: 4096,
  },
})
