import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const iconsDir = path.join(__dirname, 'public', 'icons');
if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir, { recursive: true });
}

// MeteoConsensus icon: full-bleed sky gradient, white cloud, amber lightning bolt.
// Full-bleed (no rounded corners here): iOS/Android apply their own masks.
const svg = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#38bdf8"/>
      <stop offset="0.55" stop-color="#0284c7"/>
      <stop offset="1" stop-color="#0c4a6e"/>
    </linearGradient>
    <linearGradient id="bolt" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fde68a"/>
      <stop offset="1" stop-color="#f59e0b"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <g fill="#ffffff" opacity="0.98">
    <ellipse cx="256" cy="235" rx="130" ry="78"/>
    <circle cx="175" cy="220" r="62"/>
    <circle cx="340" cy="218" r="66"/>
    <rect x="150" y="235" width="215" height="60" rx="30"/>
  </g>
  <g fill="#e0f2fe" opacity="0.85">
    <ellipse cx="256" cy="252" rx="105" ry="52"/>
  </g>
  <polygon points="276,250 216,360 252,360 236,440 310,322 270,322" fill="url(#bolt)" stroke="#fffbeb" stroke-width="10" stroke-linejoin="round"/>
</svg>`;

const targets = [512, 192, 180, 167, 152, 120];

for (const size of targets) {
  const out = path.join(iconsDir, `icon-${size}.png`);
  // eslint-disable-next-line no-await-in-loop
  await sharp(Buffer.from(svg(Math.max(size, 512))), { density: 144 })
    .resize(size, size, { fit: 'cover' })
    .flatten({ background: '#0284c7' })
    .png({ compressionLevel: 9 })
    .toFile(out);
  console.log(`Generata ${out}`);
}

// Alias iOS classico in public/ (fallback se il manifest non viene letto)
fs.copyFileSync(path.join(iconsDir, 'icon-180.png'), path.join(__dirname, 'public', 'apple-touch-icon.png'));
console.log('Generata public/apple-touch-icon.png');
console.log('Icone MeteoConsensus generate correttamente.');
