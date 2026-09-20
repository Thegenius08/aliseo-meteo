// Genera ATMO.ico (multi-dimensione) dall'icona dell'app, cosi' ATMO.exe puo'
// usare la STESSA icona dell'applicazione. Uso: npm run icon:exe
//
// Sorgente preferita: public/app-icon/icon-512.png (fallback 192/180/source).
// L'ICO contiene PNG (formato supportato da Windows Vista+) alle dimensioni
// standard 16/24/32/48/64/128/256. Vive nella radice, fuori da dist/.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, '..');
const appIconDir = path.join(rootDir, 'public', 'app-icon');
const SIZES = [16, 24, 32, 48, 64, 128, 256];

function pickSource() {
  const candidates = ['icon-512.png', 'icon-192.png', 'icon-180.png', 'source.png'];
  for (const name of candidates) {
    const candidate = path.join(appIconDir, name);
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('Nessuna icona trovata in public/app-icon (manca icon-512.png?).');
}

async function buildIco(sourcePath, outPath) {
  const images = [];
  for (const size of SIZES) {
    const png = await sharp(sourcePath)
      .resize(size, size, { fit: 'cover' })
      .png({ compressionLevel: 9 })
      .toBuffer();
    images.push({ size, png });
  }

  const count = images.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(count, 4);

  const entries = Buffer.alloc(16 * count);
  let offset = 6 + 16 * count;
  images.forEach((img, i) => {
    const e = i * 16;
    const dim = img.size >= 256 ? 0 : img.size; // 0 significa 256 nell'ICO
    entries.writeUInt8(dim, e + 0); // width
    entries.writeUInt8(dim, e + 1); // height
    entries.writeUInt8(0, e + 2); // palette
    entries.writeUInt8(0, e + 3); // reserved
    entries.writeUInt16LE(1, e + 4); // color planes
    entries.writeUInt16LE(32, e + 6); // bits per pixel
    entries.writeUInt32LE(img.png.length, e + 8);
    entries.writeUInt32LE(offset, e + 12);
    offset += img.png.length;
  });

  const ico = Buffer.concat([header, entries, ...images.map((img) => img.png)]);
  fs.writeFileSync(outPath, ico);
  return { bytes: ico.length, count };
}

const source = pickSource();
const out = path.join(rootDir, 'ATMO.ico');
const result = await buildIco(source, out);
console.log(`Icona EXE generata: ${path.relative(rootDir, out)} (${result.count} dimensioni, ${result.bytes} byte) da ${path.basename(source)}`);
