#!/usr/bin/env bun
// Draws the card drawables of the home screen widgets from the extension's own
// pen and looks, so no color or line is typed by hand.
//
//   bun mobile/tools/export-pen.mjs          write them into mobile/core/design/src/main/res
//   bun mobile/tools/export-pen.mjs --check  fail when a written file differs
//
// The paper line is drawn here into a 9-patch with the random hand of app/pen/pen.js:
// the corners keep their size and the edges stretch. All wobble is inside the corners,
// so an edge is a straight ruled line at any size. It is a drawable of its own that lies
// over the card: inside a layer-list with a gradient Android did not scale it to the
// screen. The grain tiles (drawable-nodpi) are binary cuts of public/textures and are
// not made here.
//
// A launcher may round a widget far more than the system says, up to 48 dp. So the
// line does not follow the card's radius: it lies 5 dp in with a radius of 34 dp,
// which no such corner reaches. A card under 120 dp has words near its corners, so
// it takes a plain line with less curve (WidgetTheme.line). Cards themselves use
// @dimen/um_card_radius.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { deflateSync } from 'node:zlib';

const root = join(import.meta.dir, '../..');
const res = join(root, 'mobile/core/design/src/main/res');
const load = (path) => import(join(root, 'app', path));

const { makeRandom } = await load('pen/pen.js');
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
const SAMPLES = 4;
// In dp. The outer side of the line is INSET from the card's edge.
const INSET = 5;
const RADIUS = 34; // of the middle of the line
const WIDTH = 1.5;
const CORNER = 43; // keeps its size: the inset, the arc and a short straight end
const STRETCH = 3; // identical straight pixels, so that scaling for a density keeps one
const SMALL = [12, 20, 24]; // radii of the plain lines of cards under 120 dp

/**
 * The outer and inner side of the line around one corner, in dp from that corner:
 * from the left edge, up and round to the top edge. Both ends have exactly the
 * normal place and width, so that the straight part joins without a step.
 */
function cornerLine(seed) {
  const random = makeRandom(seed);
  const radius = RADIUS - WIDTH / 2; // of the outer side
  const at = INSET + radius;
  const straight = CORNER - at;
  const arc = (radius * Math.PI) / 2;
  const length = straight * 2 + arc;
  const phase = random() * Math.PI * 2;
  const drift = random.range(0.35, 0.5);
  const heavy = random.range(0.4, 0.55);
  const thinAt = random.range(0.1, 0.2);
  const bump = (t, middle, wide) => Math.exp(-(((t - middle) / wide) ** 2));
  const outer = [];
  const inner = [];
  const steps = 160;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const s = t * length;
    let x;
    let y;
    let nx; // towards the middle of the card
    let ny;
    if (s < straight) [x, y, nx, ny] = [INSET, CORNER - s, 1, 0];
    else if (s > straight + arc) [x, y, nx, ny] = [at + (s - straight - arc), INSET, 0, 1];
    else {
      const a = Math.PI + (s - straight) / radius;
      [nx, ny] = [-Math.cos(a), -Math.sin(a)];
      [x, y] = [at - radius * nx, at - radius * ny];
    }
    const ends = Math.sin(Math.PI * t) ** 2;
    // The hand only wanders inwards: outwards it would come near the launcher's cut.
    const off = drift * ends * (0.5 + 0.5 * Math.sin(Math.PI * 3 * t + phase));
    const width = WIDTH * (1 + ends * (heavy * bump(t, 0.55, 0.2) - 1.2 * heavy * bump(t, thinAt, 0.1)));
    outer.push([x + nx * off, y + ny * off]);
    inner.push([x + nx * (off + width), y + ny * (off + width)]);
  }
  return { outer, inner };
}

/** The whole line in pixels of a square picture of `size`: the outer side, then the inner one back. */
function outline(size) {
  const [tl, tr, br, bl] = ['tl', 'tr', 'br', 'bl'].map(cornerLine);
  const far = size / SCALE;
  const side = (key) => [
    ...tl[key],
    ...tr[key].map(([x, y]) => [far - x, y]).reverse(),
    ...br[key].map(([x, y]) => [far - x, far - y]),
    ...bl[key].map(([x, y]) => [x, far - y]).reverse(),
  ];
  const outer = side('outer');
  const inner = side('inner');
  // The two joins between the sides lie on each other and cancel out.
  return [...outer, outer[0], inner[0], ...inner.reverse()].map(([x, y]) => [x * SCALE, y * SCALE]);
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
  const size = CORNER * 2 * SCALE + STRETCH;
  const full = size + 2; // one px of markers on each side
  const pixels = Buffer.alloc(full * full * 4);
  const put = (x, y, color) => pixels.set(color, (y * full + x) * 4);
  const cover = coverage(outline(size), size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const c = cover[y * size + x];
      if (c > 0) put(x + 1, y + 1, [r, g, b, Math.round(a * c * 255)]);
    }
  }
  const black = [0, 0, 0, 255];
  for (let i = CORNER * SCALE; i < size - CORNER * SCALE; i++) {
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

const RADIUS_OF_CARD = 'android:radius="@dimen/um_card_radius"';

function paper(mode) {
  const v = vars('paper', mode === 'dark');
  const [start, center, end] = gradient(v['--card-texture']);
  return xml(`<layer-list ${NS}>
    <item>
        <shape android:shape="rectangle">
            <solid android:color="${android(rgba(v['--card-bg']))}" />
            <corners ${RADIUS_OF_CARD} />
        </shape>
    </item>
    <!-- Older Android does not clip the card, so the square corners of the grain are held in. -->
    <item android:bottom="@dimen/um_grain_inset" android:left="@dimen/um_grain_inset" android:right="@dimen/um_grain_inset" android:top="@dimen/um_grain_inset">
        <bitmap android:src="@drawable/grain_${mode}" android:tileMode="repeat" />
    </item>
    <item>
        <shape android:shape="rectangle">
            <gradient android:angle="315" android:startColor="${android(start)}" android:centerColor="${android(center)}" android:endColor="${android(end)}" />
            <corners ${RADIUS_OF_CARD} />
        </shape>
    </item>
</layer-list>
`);
}

// No frost on a home screen: the card color is dense enough to read on any wallpaper.
// No border either: a line on the very edge is cut at the corners by the launcher.
function glass(mode) {
  const v = vars('glass', mode === 'dark');
  const [r, g, b] = rgba(v['--modal-bg']);
  const [start, end] = gradient(v['--card-texture']);
  return xml(`<layer-list ${NS}>
    <item>
        <shape android:shape="rectangle">
            <solid android:color="${android([r, g, b, mode === 'dark' ? 0.6 : 0.8])}" />
            <corners ${RADIUS_OF_CARD} />
        </shape>
    </item>
    <item>
        <shape android:shape="rectangle">
            <gradient android:angle="270" android:startColor="${android(start)}" android:centerColor="${android(end)}" android:endColor="${android(end)}" />
            <corners ${RADIUS_OF_CARD} />
        </shape>
    </item>
</layer-list>
`);
}

// White shapes that the widget tints with the card color of its look.
const flat = xml(`<shape ${NS} android:shape="rectangle">
    <solid android:color="#ffffffff" />
    <corners ${RADIUS_OF_CARD} />
</shape>
`);

// The line of a card under 120 dp. The 24 dp one stays whole up to a cut of 40 dp.
const plainLine = (radius, color) =>
  xml(`<layer-list ${NS}>
    <item android:bottom="${INSET}dp" android:left="${INSET}dp" android:right="${INSET}dp" android:top="${INSET}dp">
        <shape android:shape="rectangle">
            <solid android:color="#00000000" />
            <stroke android:width="${WIDTH}dp" android:color="@color/${color}" />
            <corners android:radius="${radius}dp" />
        </shape>
    </item>
</layer-list>
`);

const files = {
  'drawable-xxhdpi/card_line_light.9.png': ninePatch(penLight),
  'drawable-xxhdpi/card_line_dark.9.png': ninePatch(penDark),
  'drawable-xxhdpi/card_line.9.png': ninePatch(penLight),
  'drawable-night-xxhdpi/card_line.9.png': ninePatch(penDark),
  'drawable/card_flat_solid.xml': flat,
  'drawable/card_flat_retro.xml': flat,
  'values/pen.xml': xml(`<resources>
    <color name="um_pen_line_light">${android(penLight)}</color>
    <color name="um_pen_line_dark">${android(penDark)}</color>
    <color name="um_pen_line">${android(penLight)}</color>
</resources>
`),
  'values-night/pen.xml': xml(`<resources>
    <color name="um_pen_line">${android(penDark)}</color>
</resources>
`),
};
for (const radius of SMALL) {
  files[`drawable/card_line_small_${radius}_light.xml`] = plainLine(radius, 'um_pen_line_light');
  files[`drawable/card_line_small_${radius}_dark.xml`] = plainLine(radius, 'um_pen_line_dark');
  files[`drawable/card_line_small_${radius}.xml`] = plainLine(radius, 'um_pen_line');
}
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
