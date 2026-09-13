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
  console.log('Fatto: ricarica l\u2019app (dev) o rilancia `npm run build`.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
