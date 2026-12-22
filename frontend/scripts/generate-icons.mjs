// Generates the app icons and iPhone splash screens as PNG files.
// No extra packages: draws a white heart on a teal background pixel by pixel.
// Run from frontend/: node scripts/generate-icons.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const TEAL = [13, 148, 136]; // #0d9488, same as theme_color
const WHITE = [255, 255, 255];

// Minimal PNG encoder (RGB, 8-bit).
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(width, height, rgb) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // colour type RGB
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0; // filter: none
    rgb.copy(raw, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// Classic heart curve: (x^2 + y^2 - 1)^3 - x^2 * y^3 <= 0
function insideHeart(x, y) {
  const a = x * x + y * y - 1;
  return a * a * a - x * x * y * y * y <= 0;
}

// heartSize = width of the heart in pixels, centred in the image.
function drawImage(width, height, heartSize) {
  const rgb = Buffer.alloc(width * 3 * height);
  const cx = width / 2;
  const cy = height / 2;
  const scale = 2.4 / heartSize; // the heart curve is about 2.4 units wide
  const samples = 3; // 3x3 supersampling for smooth edges
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      let hits = 0;
      // Skip work far from the heart
      if (Math.abs(px - cx) < heartSize * 0.6 && Math.abs(py - cy) < heartSize * 0.6) {
        for (let sy = 0; sy < samples; sy++) {
          for (let sx = 0; sx < samples; sx++) {
            const x = (px + (sx + 0.5) / samples - cx) * scale;
            const y = -(py + (sy + 0.5) / samples - cy) * scale + 0.15;
            if (insideHeart(x, y)) hits++;
          }
        }
      }
      const t = hits / (samples * samples);
      const i = (py * width + px) * 3;
      for (let c = 0; c < 3; c++) rgb[i + c] = Math.round(TEAL[c] * (1 - t) + WHITE[c] * t);
    }
  }
  return encodePng(width, height, rgb);
}

mkdirSync("public/icons", { recursive: true });
mkdirSync("public/splash", { recursive: true });

// Full-bleed square icons. The heart stays inside the maskable safe zone.
writeFileSync("public/icons/icon-192.png", drawImage(192, 192, 192 * 0.5));
writeFileSync("public/icons/icon-512.png", drawImage(512, 512, 512 * 0.5));
writeFileSync("public/icons/maskable-512.png", drawImage(512, 512, 512 * 0.42));
writeFileSync("app/apple-icon.png", drawImage(180, 180, 180 * 0.5));
writeFileSync("app/icon.png", drawImage(64, 64, 64 * 0.55));

// iPhone splash screens (portrait, device pixels). Android builds its own
// splash from the manifest name, icon and background colour.
export const SPLASH = [
  { w: 750, h: 1334, dw: 375, dh: 667, r: 2 }, // iPhone SE / 8
  { w: 1170, h: 2532, dw: 390, dh: 844, r: 3 }, // iPhone 12, 13, 14
  { w: 1179, h: 2556, dw: 393, dh: 852, r: 3 }, // iPhone 14 Pro, 15, 16
  { w: 1284, h: 2778, dw: 428, dh: 926, r: 3 }, // iPhone 12-14 Pro Max / Plus
  { w: 1290, h: 2796, dw: 430, dh: 932, r: 3 }, // iPhone 15/16 Plus, Pro Max
];
for (const s of SPLASH) {
  writeFileSync(`public/splash/splash-${s.w}x${s.h}.png`, drawImage(s.w, s.h, s.w * 0.28));
}
console.log("Icons and splash screens written.");
