#!/usr/bin/env bun
// Draws the card drawables of the home screen widgets from the extension's own
// pen and looks, so no color or line is typed by hand.
//
//   bun mobile/tools/export-pen.mjs          write them into mobile/core/design/src/main/res
//   bun mobile/tools/export-pen.mjs --check  fail when a written file differs
//
// The paper outline is app/pen/pen.js drawn once into a 9-patch: the corners keep
// their size and the edges stretch. It is a drawable of its own that lies over the
// card: inside a layer-list with a gradient Android did not scale it to the screen. The grain tiles (drawable-nodpi) are binary
// cuts of public/textures and are not made here.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { deflateSync } from 'node:zlib';

const root = join(import.meta.dir, '../..');
const res = join(root, 'mobile/core/design/src/main/res');
const load = (path) => import(join(root, 'app', path));

const { box } = await load('pen/pen.js');
const { lookVars } = await load('theme/paint.js');

// ─── Colors ──────────────────────────────────────────────────────────────────

/** `#rgb`, `#rrggbb`, `rgb()`, `rgba()` or `transparent` as [r, g, b, a]. */
function rgba(raw) {
  const value = raw.trim();
  if (value === 'transparent') return [0, 0, 0, 0];
  if (value.startsWith('#')) {
    const h = value.length === 4 ? [...value.slice(1)].map((c) => c + c).join('') : value.slice(1);
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1);
  }
  const m = value.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[,/]\s*([\d.]+)(%?))?\s*\)$/);
  if (!m) throw new Error(`cannot read the color ${value}`);
  return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : m[4] / (m[5] ? 100 : 1)];
}
const hex = (n) => Math.round(n).toString(16).padStart(2, '0');
const android = ([r, g, b, a]) => `#${hex(a * 255)}${hex(r)}${hex(g)}${hex(b)}`;

/** The colors of the first `linear-gradient()` of a CSS value, in order. */
function gradient(css) {
  const inner = css.match(/linear-gradient\(\d+deg,((?:[^()]|\([^()]*\))*)\)/)[1];
  return inner.match(/rgba?\([^()]*\)|transparent|#[0-9a-f]{3,8}/gi).map(rgba);
}

const paperScss = readFileSync(join(root, 'app/styles/_paper.scss'), 'utf8');
const penLines = [...paperScss.matchAll(/--pen-line:\s*(rgb\([^)]*\));/g)].map((m) => rgba(m[1]));
if (penLines.length !== 2) throw new Error('_paper.scss: expected a light and a dark --pen-line');
const [penLight, penDark] = penLines;

const vars = (cardStyle, dark) => lookVars({ cardStyle, accent: 'Cocoa', palette: 'nord' }, dark);

// ─── The 9-patch ─────────────────────────────────────────────────────────────

const SCALE = 3; // xxhdpi
const SIZE = 128; // css px
const CORNER = 16; // css px that keep their size
const SAMPLES = 4;

/** The corner points of a pen path, which is written in tenths of a pixel. */
function points(d) {
  const n = d.match(/-?\d+/g).map(Number);
  const out = [[n[0], n[1]]];
  for (let i = 2; i < n.length; i += 2) {
    const [x, y] = out[out.length - 1];
    out.push([x + n[i], y + n[i + 1]]);
  }
  return out.map(([x, y]) => [(x / 10) * SCALE, (y / 10) * SCALE]);
}

/** How much of each pixel the outline covers, by the nonzero rule, as the browser fills it. */
function coverage(outline, size) {
  const cover = new Float64Array(size * size);
  for (let row = 0; row < size * SAMPLES; row++) {
    const y = (row + 0.5) / SAMPLES;
    const hits = [];
    outline.forEach(([ax, ay], i) => {
      const [bx, by] = outline[(i + 1) % outline.length];
      if (ay <= y !== by <= y) hits.push([ax + ((y - ay) / (by - ay)) * (bx - ax), by > ay ? 1 : -1]);
    });
    hits.sort((a, b) => a[0] - b[0]);
    let winding = 0;
    for (let i = 0; i < hits.length - 1; i++) {
      winding += hits[i][1];
      if (!winding) continue;
      const from = Math.max(0, Math.ceil(hits[i][0] * SAMPLES - 0.5));
      const to = Math.min(size * SAMPLES, Math.ceil(hits[i + 1][0] * SAMPLES - 0.5));
      for (let s = from; s < to; s++) cover[Math.floor(row / SAMPLES) * size + Math.floor(s / SAMPLES)] += 1;
    }
  }
  return cover.map((c) => c / (SAMPLES * SAMPLES));
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(Bun.hash.crc32(body), body.length + 4);
  return out;
}

function png(width, height, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bit RGBA
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) pixels.copy(rows, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function ninePatch([r, g, b, a]) {
  const size = SIZE * SCALE;
  const full = size + 2; // one px of markers on each side
  const pixels = Buffer.alloc(full * full * 4);
  const put = (x, y, color) => pixels.set(color, (y * full + x) * 4);
  // The line of PenOutline.jsx, right at the edge and calmer, as its edges get stretched.
  const pen = { width: 2.5, inset: 0.1, radius: 9, wander: 0.3 };
  const cover = coverage(points(box(SIZE, SIZE, 'card', pen)), size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const c = cover[y * size + x];
      if (c > 0) put(x + 1, y + 1, [r, g, b, Math.round(a * c * 255)]);
    }
  }
  const black = [0, 0, 0, 255];
  for (let i = CORNER * SCALE; i < (SIZE - CORNER) * SCALE; i++) {
    put(i + 1, 0, black); // stretches across
    put(0, i + 1, black); // stretches down
  }
  for (let i = 1; i <= size; i++) {
    put(i, full - 1, black); // no padding
    put(full - 1, i, black);
  }
  return png(full, full, pixels);
}

// ─── Drawables ───────────────────────────────────────────────────────────────

const xml = (body) =>
  `<?xml version="1.0" encoding="utf-8"?>\n<!-- Written by mobile/tools/export-pen.mjs. Do not edit. -->\n${body}`;
const NS = 'xmlns:android="http://schemas.android.com/apk/res/android"';

// The corners of --card-radius of paper: "10px 9px 11px 9px", top left first.
const [tl, tr, br, bl] = vars('paper', false)['--card-radius'].split(' ').map((v) => parseInt(v, 10));
const paperCorners = `android:topLeftRadius="${tl}dp" android:topRightRadius="${tr}dp" android:bottomRightRadius="${br}dp" android:bottomLeftRadius="${bl}dp"`;

function paper(mode) {
  const v = vars('paper', mode === 'dark');
  const [start, center, end] = gradient(v['--card-texture']);
  return xml(`<layer-list ${NS}>
    <item>
        <shape android:shape="rectangle">
            <solid android:color="${android(rgba(v['--card-bg']))}" />
            <corners ${paperCorners} />
        </shape>
    </item>
    <!-- Held in from the edge so that its square corners stay under the round ones. -->
    <item android:bottom="3dp" android:left="3dp" android:right="3dp" android:top="3dp">
        <bitmap android:src="@drawable/grain_${mode}" android:tileMode="repeat" />
    </item>
    <item>
        <shape android:shape="rectangle">
            <gradient android:angle="315" android:startColor="${android(start)}" android:centerColor="${android(center)}" android:endColor="${android(end)}" />
            <corners ${paperCorners} />
        </shape>
    </item>
</layer-list>
`);
}

// No frost on a home screen: the card color is dense enough to read on any wallpaper.
function glass(mode) {
  const v = vars('glass', mode === 'dark');
  const radius = parseFloat(v['--card-radius']) * 16;
  const [r, g, b] = rgba(v['--modal-bg']);
  const [start, end] = gradient(v['--card-texture']);
  return xml(`<layer-list ${NS}>
    <item>
        <shape android:shape="rectangle">
            <solid android:color="${android([r, g, b, mode === 'dark' ? 0.6 : 0.8])}" />
            <corners android:radius="${radius}dp" />
        </shape>
    </item>
    <item>
        <shape android:shape="rectangle">
            <gradient android:angle="270" android:startColor="${android(start)}" android:centerColor="${android(end)}" android:endColor="${android(end)}" />
            <corners android:radius="${radius}dp" />
            <stroke android:width="1dp" android:color="${android(rgba(v['--card-border']))}" />
        </shape>
    </item>
</layer-list>
`);
}

// White shapes that the widget tints with the card or border color of its look.
const flat = (radius) =>
  xml(`<shape ${NS} android:shape="rectangle">
    <solid android:color="#ffffffff" />
    <corners android:radius="${radius}dp" />
</shape>
`);
const edge = (radius) =>
  xml(`<shape ${NS} android:shape="rectangle">
    <!-- Without a clear fill a tint paints the whole shape. -->
    <solid android:color="#00000000" />
    <stroke android:width="1dp" android:color="#ffffffff" />
    <corners android:radius="${radius}dp" />
</shape>
`);
const radiusOf = (style) => parseFloat(vars(style, false)['--card-radius']) * 16;

const files = {
  'drawable-xxhdpi/card_pen_light.9.png': ninePatch(penLight),
  'drawable-xxhdpi/card_pen_dark.9.png': ninePatch(penDark),
  'drawable-xxhdpi/card_pen.9.png': ninePatch(penLight),
  'drawable-night-xxhdpi/card_pen.9.png': ninePatch(penDark),
  'drawable/card_flat_solid.xml': flat(radiusOf('solid')),
  'drawable/card_flat_retro.xml': flat(radiusOf('retro')),
  'drawable/card_edge_solid.xml': edge(radiusOf('solid')),
  'values/pen.xml': xml(`<resources>
    <color name="um_pen_line_light">${android(penLight)}</color>
    <color name="um_pen_line_dark">${android(penDark)}</color>
</resources>
`),
};
// _light and _dark are fixed, the name without a mode follows the phone.
for (const [name, draw] of [['paper', paper], ['glass', glass]]) {
  files[`drawable/card_${name}_light.xml`] = draw('light');
  files[`drawable/card_${name}_dark.xml`] = draw('dark');
  files[`drawable/card_${name}.xml`] = draw('light');
  files[`drawable-night/card_${name}.xml`] = draw('dark');
}

const check = process.argv.includes('--check');
let stale = 0;
for (const [name, content] of Object.entries(files)) {
  const path = join(res, name);
  const bytes = Buffer.from(content);
  if (!check) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
    console.log(`wrote ${relative(root, path)}`);
  } else if (!existsSync(path) || !readFileSync(path).equals(bytes)) {
    console.error(`differs: ${relative(root, path)} (run bun mobile/tools/export-pen.mjs)`);
    stale += 1;
  }
}
if (check && !stale) console.log(`ok ${Object.keys(files).length} files`);
process.exit(stale ? 1 : 0);
