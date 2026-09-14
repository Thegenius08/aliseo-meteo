// Genera icon-180/192/512.png da public/app-icon/source.png (qualsiasi dimensione).
// Uso: salva la tua icona come public/app-icon/source.png, poi `npm run icon`.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

async function main() {
  const dir = path.join(__dirname, '..', 'public', 'app-icon');
  const src = path.join(dir, 'source.png');
  if (!fs.existsSync(src)) {
    console.error('Manca public/app-icon/source.png: salva lì la tua icona e rilancia.');
    process.exit(1);
  }
  for (const size of [180, 192, 512]) {
    const out = path.join(dir, `icon-${size}.png`);
    await sharp(src).resize(size, size, { fit: 'cover' }).png({ compressionLevel: 9 }).toFile(out);
    console.log(`Generata icon-${size}.png`);
  }
  // Variante barra di navigazione: ritaglia i bordi morti e resta leggibile in piccolo
  await sharp(src)
    .trim({ threshold: 12 })
    .resize(128, 128, { fit: 'inside', withoutEnlargement: false })
    .png({ compressionLevel: 9 })
    .toFile(path.join(dir, 'icon-nav.png'));
  console.log('Generata icon-nav.png (barra in-app)');
  console.log('Fatto: ricarica l\u2019app (dev) o rilancia `npm run build`.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
