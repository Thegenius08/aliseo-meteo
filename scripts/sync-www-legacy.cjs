// LEGACY: copia dist/ (output Vite) -> www/ (root Cordova).
// Node 14 compatible (solo fs/path, niente fs.cpSync che richiede Node 16+).
var fs = require('fs');
var path = require('path');

var root = path.join(__dirname, '..');
var dist = path.join(root, 'dist');
var www = path.join(root, 'www');

function rimraf(dir) {
  if (!fs.existsSync(dir)) return;
  fs.readdirSync(dir).forEach(function (entry) {
    var p = path.join(dir, entry);
    if (fs.lstatSync(p).isDirectory()) {
      rimraf(p);
    } else {
      fs.unlinkSync(p);
    }
  });
  fs.rmdirSync(dir);
}

function copyRecursive(src, dest) {
  var stat = fs.statSync(src);
  if (stat.isDirectory()) {
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    fs.readdirSync(src).forEach(function (entry) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    });
  } else {
    if (!fs.existsSync(path.dirname(dest))) fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

if (!fs.existsSync(dist)) {
  console.error('[legacy:sync] cartella dist/ non trovata. Esegui prima: npm run legacy:build');
  process.exit(1);
}

// Ricrea www/ preservando config assist? www e' generata: svuota tutto tranne .gitkeep
if (!fs.existsSync(www)) fs.mkdirSync(www, { recursive: true });
fs.readdirSync(www).forEach(function (entry) {
  if (entry === '.gitkeep') return;
  var p = path.join(www, entry);
  if (fs.lstatSync(p).isDirectory()) rimraf(p);
  else fs.unlinkSync(p);
});

copyRecursive(dist, www);
console.log('[legacy:sync] dist/ -> www/ completato.');
