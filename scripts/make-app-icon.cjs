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

  // Splash screen iOS: eliminano il flash bianco all'avvio della PWA.
  // Sfondo scuro dell'app + logo centrato, alle risoluzioni dei device comuni.
  const splashDir = path.join(__dirname, '..', 'public', 'splash');
  if (!fs.existsSync(splashDir)) fs.mkdirSync(splashDir, { recursive: true });

  const SPLASHES = [
    [1290, 2796], // iPhone 15 Pro Max / 14 Pro Max
    [1179, 2556], // iPhone 15 Pro / 14 Pro
    [1284, 2778], // iPhone 14 Plus / 12-13 Pro Max
    [1170, 2532], // iPhone 12/13/14
    [1125, 2436], // iPhone X / XS / 11 Pro
    [828, 1792],  // iPhone XR / 11
    [750, 1334],  // iPhone SE 2/3 / 8
  ];

  for (const [w, h] of SPLASHES) {
    const logo = await sharp(src).resize(Math.round(w * 0.28), null, { fit: 'inside' }).toBuffer();
    const logoMeta = await sharp(logo).metadata();
    await sharp({
      create: { width: w, height: h, channels: 4, background: '#020617' },
    })
      .composite([{ input: logo, left: Math.round((w - logoMeta.width) / 2), top: Math.round((h - logoMeta.height) / 2) }])
      .png({ compressionLevel: 9 })
      .toFile(path.join(splashDir, `splash-${w}x${h}.png`));
    console.log(`Generata splash-${w}x${h}.png`);
  }
  console.log('Fatto: ricarica l\u2019app (dev) o rilancia `npm run build`.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
