// アプリアイコン: 氷色の地にテント（コード製 SVG）を置く。  node scripts/build-icons.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const sharp = require('sharp');

// sprites.ts の tentArt の中身を取り出して、そのまま使う
const src = readFileSync('src/ui/sprites.ts', 'utf8');
const m = /export const tentArt[\s\S]*?`([\s\S]*?)`,\n  \);/.exec(src);
if (!m) throw new Error('tentArt が見つからない');
const body = m[1];
const svg = (size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">` +
  `<rect width="100" height="100" fill="#78b66f"/><ellipse cx="50" cy="96" rx="60" ry="20" fill="#e9f6d6"/>` +
  `<g transform="translate(14 8) scale(0.72)">${body}</g></svg>`;
for (const [size, name] of [[192, 'icon-192.png'], [512, 'icon-512.png'], [180, 'apple-touch-icon.png'], [64, 'favicon.png']]) {
  await sharp(Buffer.from(svg(size))).png({ compressionLevel: 9 }).toFile(`public/${name}`);
}
console.log('icons done');
