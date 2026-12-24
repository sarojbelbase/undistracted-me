/**
 * make-paper-texture.mjs: makes the paper the app paints on, two seamless
 * 480 px tiles: public/textures/paper-light.png and paper-dark.png.
 *
 *   node scripts/make-paper-texture.mjs
 *
 * then convert them to lossless WebP (any tool), for example with Pillow:
 *   python3 -c "from PIL import Image; [Image.open(f'public/textures/paper-{t}.png').save(f'public/textures/paper-{t}.webp', 'WEBP', lossless=True, method=6) for t in ('light','dark')]"
 * and delete the PNGs. Keep each file under 150 KB.
 *
 * A sheet is a height map with the light at the top left: the felt it was
 * pressed on, the tooth of the pulp and a few fibres, plus slow differences in
 * density. Every pixel is shade or light with some transparency, so the tile
 * works on any color. To make it quieter, lower the numbers in LOOKS: never
 * fade it with CSS opacity on the surface.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { makeRandom } from '../app/pen/pen.js';

const SIZE = 480;

// How strong each part is, as opacity (0 to 255) at its strongest. `shine` is how
// much of it the lit side gets, `step` the smallest change (bigger: smaller file).
const LOOKS = {
  light: { shade: [92, 68, 40], light: [255, 255, 255], felt: 4.6, tooth: 9, cloud: 4, fibre: 24, shine: 1.2, step: 1 },
  dark: { shade: [0, 0, 0], light: [255, 240, 214], felt: 8, tooth: 10, cloud: 3, fibre: 30, shine: 0.36, step: 2 },
};

const wrap = (n) => ((n % SIZE) + SIZE) % SIZE;

/** Smooth noise that repeats after SIZE: (x, y) => -1..1, with bumps of about `cell` px. */
function noise(random, cell, stretch = 1) {
  const cols = Math.round(SIZE / cell);
  const rows = Math.round(SIZE / (cell * stretch));
  const knots = Float32Array.from({ length: cols * rows }, () => random() * 2 - 1);
  const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const u = (wrap(x) / SIZE) * cols;
    const v = (wrap(y) / SIZE) * rows;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const a = ease(u - i);
    const b = ease(v - j);
    const at = (p, q) => knots[(q % rows) * cols + (p % cols)];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

/** Short bent fibres as a map of how much of one lies on each pixel. */
function fibres(random, count) {
  const map = new Float32Array(SIZE * SIZE);
  for (let n = 0; n < count; n++) {
    const length = random.range(7, 26);
    const strength = random.range(0.3, 1) * (random() < 0.5 ? 1 : -0.7);
    const wide = random.range(0.35, 0.75);
    let angle = random() * Math.PI * 2;
    const bend = random.near() * 0.09;
    let x = random() * SIZE;
    let y = random() * SIZE;
    for (let s = 0; s < length; s += 0.5) {
      const thin = Math.min(1, s / 4, (length - s) / 4);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const px = Math.floor(x) + dx;
          const py = Math.floor(y) + dy;
          const near = Math.max(0, 1 - Math.hypot(px + 0.5 - x, py + 0.5 - y) / (wide + 0.5));
          const k = wrap(py) * SIZE + wrap(px);
          const value = strength * near * thin;
          if (Math.abs(value) > Math.abs(map[k])) map[k] = value;
        }
      }
      angle += bend;
      x += Math.cos(angle) * 0.5;
      y += Math.sin(angle) * 0.5;
    }
  }
  return map;
}

function sheet({ shade, light, felt, tooth, cloud, fibre, shine, step }) {
  const random = makeRandom('paper');
  const big = noise(random, 12, 0.8);
  const mid = noise(random, 6);
  const fine = noise(random, 3.2);
  const pulp = noise(random, 1.6);
  const slow = noise(random, 120, 0.7);
  const slower = noise(random, 48);
  const threads = fibres(random, 150);
  // Pushes the bumps about, so they do not line up in rows.
  const pushX = noise(random, 40);
  const pushY = noise(random, 40);
  // How much the sheet falls away from the light at a pixel.
  const slope = (height, x, y, reach) => height(x + reach, y + reach) - height(x - reach, y - reach);
  const data = Buffer.alloc((SIZE * 4 + 1) * SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x + 7 * pushX(x, y);
      const v = y + 7 * pushY(x, y);
      const bumps = 0.7 * slope(big, u, v, 3) + 0.6 * slope(mid, u, v, 2);
      const grain = 0.5 * slope(fine, x, y, 1) + 0.5 * pulp(x, y);
      const density = Math.max(0, 0.6 * slow(x, y) + 0.4 * slower(x, y));
      const tone = -felt * bumps - tooth * grain - cloud * density * 2 + fibre * threads[y * SIZE + x];
      const value = tone < 0 ? -tone : tone * shine;
      const at = y * (SIZE * 4 + 1) + 1 + x * 4;
      const [r, g, b] = tone < 0 ? shade : light;
      const alpha = Math.min(255, Math.round(value / step) * step);
      if (alpha) data.set([r, g, b, alpha], at);
    }
  }
  return data;
}

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function chunk(type, body) {
  const all = Buffer.concat([Buffer.from(type), body]);
  let crc = 0xffffffff;
  for (const byte of all) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  const head = Buffer.alloc(4);
  const tail = Buffer.alloc(4);
  head.writeUInt32BE(body.length);
  tail.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([head, all, tail]);
}

function png(data) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(SIZE, 0);
  header.writeUInt32BE(SIZE, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(data, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

mkdirSync('public/textures', { recursive: true });
for (const [name, look] of Object.entries(LOOKS)) {
  const file = png(sheet(look));
  writeFileSync(`public/textures/paper-${name}.png`, file);
  console.log(`public/textures/paper-${name}.png`, file.length, 'bytes');
}
