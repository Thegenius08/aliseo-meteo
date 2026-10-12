/**
 * Prepara il container iOS xtool a partire dalla build web.
 *
 * Passi (cross-platform: Windows/Linux/macOS):
 *   1. npm run build  -> dist/
 *   2. copia dist/ in  xtool/Sources/Aliseo/Resources/web/
 *   3. genera l'icona 1024x1024  xtool/Resources/AppIcon.png  (da source.png)
 *   4. verifica che gli asset critici siano presenti
 *
 * NON compila l'app iOS: quello richiede la toolchain xtool su Linux/WSL/macOS
 * (vedi docs/IOS-XTOOL.md). Questo script è eseguibile anche su Windows.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const distDir = path.join(root, 'dist');
const webDir = path.join(root, 'xtool', 'Sources', 'Aliseo', 'Resources', 'web');
const iconSrc = path.join(root, 'public', 'app-icon', 'source.png');
const iconDst = path.join(root, 'xtool', 'Resources', 'AppIcon.png');

const REQUIRED = ['index.html', 'manifest.json', 'sw.js'];
let failed = false;

function log(msg) { console.log(`[ios-xtool] ${msg}`); }
function fail(msg) { console.error(`[ios-xtool] ERRORE: ${msg}`); failed = true; }

// 1) Build web
log('build web: npm run build');
// Comando unico con shell: su Windows `npm` è `npm.cmd` e Node 24 richiede
// shell:true; passare una stringa (non un array) evita il warning di escaping.
const build = spawnSync('npm run build', { cwd: root, stdio: 'inherit', shell: true });
if (build.status !== 0) { fail('npm run build fallita'); process.exit(1); }
if (!fs.existsSync(distDir)) { fail('dist/ non trovata dopo la build'); process.exit(1); }

// 2) Copia dist -> Resources/web
log(`copio dist/ -> ${path.relative(root, webDir)}`);
fs.rmSync(webDir, { recursive: true, force: true });
fs.mkdirSync(webDir, { recursive: true });
fs.cpSync(distDir, webDir, { recursive: true });
// Mantiene la cartella nel repo anche a build pulita (web/* è git-ignorata).
fs.writeFileSync(
  path.join(webDir, '.gitkeep'),
  'Questa cartella contiene la build web (dist/) copiata da scripts/ios-xtool-prepare.mjs.\n',
);

// 3) Verifica asset critici
for (const f of REQUIRED) {
  const p = path.join(webDir, f);
  if (!fs.existsSync(p)) fail(`asset critico mancante: ${f}`);
}
const assetsDir = path.join(webDir, 'assets');
if (!fs.existsSync(assetsDir) || fs.readdirSync(assetsDir).length === 0) {
  fail('cartella assets/ vuota o assente (bundle JS/CSS non copiato)');
}

// 4) Icona 1024x1024 per xtool
if (fs.existsSync(iconSrc)) {
  try {
    const { default: sharp } = await import('sharp');
    fs.mkdirSync(path.dirname(iconDst), { recursive: true });
    await sharp(iconSrc).resize(1024, 1024, { fit: 'cover' }).png().toFile(iconDst);
    const m = await sharp(iconDst).metadata();
    log(`icona generata: ${path.relative(root, iconDst)} (${m.width}x${m.height})`);
  } catch (e) {
    fail(`generazione icona fallita (serve 'sharp'): ${e.message}`);
  }
} else {
  fail(`sorgente icona assente: ${path.relative(root, iconSrc)}`);
}

// Riepilogo
const webFiles = fs.existsSync(webDir) ? fs.readdirSync(webDir).length : 0;
log(`web pronta in ${path.relative(root, webDir)} (${webFiles} voci)`);
log('prossimo passo (host Linux/WSL/macOS):  cd xtool && xtool dev');

if (failed) process.exit(1);
log('OK');
