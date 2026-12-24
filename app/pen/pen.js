// Parts taken from Looseleaf (MIT, github.com/kevintngo/looseleaf): public/licenses/looseleaf.txt
//
// A small pen. Every shape is one closed outline that is filled, so a line can
// get thicker where the hand slows down. The same seed always draws the same
// line. Paths are written in tenths of a pixel (whole numbers keep them short):
// draw them with transform="scale(.1)" or a viewBox ten times the size.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** A seeded random source: () => 0..1, with a few helpers on it. */
export function makeRandom(seed) {
  let s = 0x811c9dc5;
  for (const c of String(seed)) s = Math.imul(s ^ c.charCodeAt(0), 0x01000193);
  s = Math.imul(s ^ (s >>> 16), 0x85ebca6b);
  s ^= s >>> 13;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (a, b) => a + (b - a) * next();
  // Near 0 most of the time, never further than 1.
  next.near = () => (next() + next() + next()) / 1.5 - 1;
  return next;
}

/** Smooth noise along a line: distance => -1..1, with one bump per `wave` px. */
function makeNoise(random, length, wave) {
  const knots = Array.from({ length: Math.ceil(length / wave) + 4 }, () => random() * 2 - 1);
  return (at) => {
    const u = clamp(at / wave, 0, knots.length - 4);
    const i = Math.floor(u);
    const t = u - i;
    const [a, b, c, d] = [knots[i], knots[i + 1], knots[i + 2], knots[i + 3]];
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  };
}

/** The points as one closed path, in tenths of a pixel. */
function closedPath(points) {
  let x = 0;
  let y = 0;
  let d = "";
  points.forEach(([px, py], i) => {
    const nx = Math.round(px * 10);
    const ny = Math.round(py * 10);
    const dx = nx - x;
    const dy = ny - y;
    if (i && !dx && !dy) return;
    d += i === 0 ? `M${nx} ${ny}l` : `${dx < 0 || d.endsWith("l") ? "" : " "}${dx}${dy < 0 ? "" : " "}${dy}`;
    x = nx;
    y = ny;
  });
  return `${d}z`;
}

/** Points every `step` px along a line, closer together where it turns. */
function walk(points, step) {
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  return out;
}

/**
 * One pen line along `points`.
 *   width  : of the nib, in px
 *   wander : how far the hand drifts off the line, in px
 *   press  : how much the width changes along the way, 0..1
 *   start / end : how wide the line begins and ends, as a part of the width
 *   step   : distance between two points on the line
 */
export function line(points, random, { width = 1.5, wander = 0.45, press = 0.3, start = 0.7, end = 0.35, step = 5 } = {}) {
  const path = walk(points, step);
  const last = path.length - 1;
  const at = [0];
  for (let i = 1; i <= last; i++) at.push(at[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const length = at[last] || 1;
  const drift = makeNoise(random, length, 85);
  const shake = makeNoise(random, length, 24);
  const slow = makeNoise(random, length, 42);
  const quick = makeNoise(random, length, 11);
  const reach = wander * clamp(length / 90, 0.35, 1);
  const lead = Math.min(length * 0.3, 3 + 3 * width);
  const left = [];
  const right = [];
  for (let i = 0; i <= last; i++) {
    const [ax, ay] = path[Math.max(0, i - 1)];
    const [bx, by] = path[Math.min(last, i + 1)];
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const nx = (by - ay) / l;
    const ny = (ax - bx) / l;
    // How sharply the line turns here: the hand slows down and leaves more ink.
    const [cx, cy] = path[i];
    const turn = Math.abs((cx - ax) * (by - cy) - (cy - ay) * (bx - cx)) / (l * l);
    const off = reach * (drift(at[i]) + 0.35 * shake(at[i]));
    let half = 0.5 * width * (1 + press * (0.8 * slow(at[i]) + 0.35 * quick(at[i]) + Math.min(1.1, turn * 5)));
    if (at[i] < lead) half *= start + (1 - start) * (at[i] / lead);
    if (length - at[i] < lead) half *= end + (1 - end) * ((length - at[i]) / lead);
    const x = cx + nx * off;
    const y = cy + ny * off;
    left.push([x + nx * half, y + ny * half]);
    right.push([x - nx * half, y - ny * half]);
  }
  return closedPath([...left, ...right.reverse()]);
}

/** A box with round corners, drawn in one go: it starts on the top edge and runs a little past itself. */
export function box(width, height, seed, { inset = 1, radius = 8, step, ...pen } = {}) {
  const random = makeRandom(seed);
  const nib = pen.width ?? 1.5;
  // The line and its wander stay inside the box.
  const wander = Math.min(pen.wander ?? 0.45, 1.2);
  const edge = inset + nib / 2;
  const skew = () => random.near() * wander * 0.7;
  const x0 = edge;
  const y0 = edge;
  const x1 = width - edge;
  const y1 = height - edge;
  const corners = [
    [x1 + skew(), y0 + skew(), 0],
    [x1 + skew(), y1 + skew(), 1],
    [x0 + skew(), y1 + skew(), 2],
    [x0 + skew(), y0 + skew(), 3],
  ];
  const from = x0 + (x1 - x0) * random.range(0.3, 0.62);
  const points = [[from, y0 + random.near() * 0.3]];
  const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (const [cx, cy, i] of corners) {
    const r = Math.min(radius * random.range(0.86, 1.14), (x1 - x0) / 2.2, (y1 - y0) / 2.2);
    const [ix, iy] = dirs[i];
    const [ox, oy] = dirs[(i + 1) % 4];
    const n = Math.max(3, Math.round(r / 1.6));
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * (Math.PI / 2);
      const back = r * (1 - Math.sin(a));
      const on = r * (1 - Math.cos(a));
      points.push([cx - ix * back + ox * on, cy - iy * back + oy * on]);
    }
  }
  const past = Math.min(width * 0.12, random.range(7, 14));
  points.push([from + past, y0 + random.range(0.2, 0.8) * wander]);
  const around = 2 * (width + height);
  return line(points, random, { width: nib, wander, step: step ?? Math.max(5, around / 190), ...pen });
}

/** A loop around something: not quite round, and the end crosses the start. */
export function loop(cx, cy, rx, ry, seed, { turns = 1.1, step = 2, ...pen } = {}) {
  const random = makeRandom(seed);
  const from = random.range(-2.9, -1.9);
  const tilt = random.near() * 0.07;
  const phase = random() * TAU;
  const drift = random.range(-0.08, -0.03);
  const n = Math.max(20, Math.ceil((rx + ry) * turns * 1.6));
  const points = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = from + t * turns * TAU;
    const k = 1 + 0.03 * Math.sin(2 * a + phase) + drift * (0.5 - t) * -1;
    const x = Math.cos(a) * rx * k;
    const y = Math.sin(a) * ry * k;
    points.push([cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt)]);
  }
  return line(points, random, { wander: 0.3, step, ...pen });
}

/** A straight rule from left to right, with the small tilt of a hand along a ruler. */
export function rule(width, y, seed, { tilt = 0.4, ...pen } = {}) {
  const random = makeRandom(seed);
  const t = random.near() * tilt;
  return line([[0.5, y - t], [width / 2, y + random.near() * tilt * 0.5], [width - 0.5, y + t]], random, { wander: 0.25, start: 0.5, end: 0.4, ...pen });
}

/** A line through words: quick, slightly uphill, thin at the end. */
export function strike(width, y, seed, pen) {
  const random = makeRandom(seed);
  const up = random.range(0.3, 1);
  return line([[0.6, y + up], [width * random.range(0.4, 0.6), y + random.near() * 0.5], [width - 0.6, y - up]], random, { start: 0.8, end: 0.25, ...pen });
}

/** A tick inside a box of `size`: short down, long up, a little too long. */
export function tick(size, seed, { width = size * 0.13, ...pen } = {}) {
  const random = makeRandom(seed);
  const j = () => random.near() * size * 0.02;
  const p = (x, y) => [x * size + j(), y * size + j()];
  return line([p(0.17, 0.52), p(0.29, 0.66), p(0.4, 0.8), p(0.44, 0.76), p(0.62, 0.46), p(0.9, 0.12)], random, {
    width, wander: size * 0.015, press: 0.25, start: 0.7, end: 0.3, step: size / 14, ...pen,
  });
}

/** One swipe of a marker over width x height: chisel ends, edges that are not quite straight. */
export function swipe(width, height, seed, { rough = 0.5, slant = 0.16, step = 9 } = {}) {
  const random = makeRandom(seed);
  const n = Math.max(3, Math.round(width / step));
  const top = makeNoise(random, width, 26);
  const bottom = makeNoise(random, width, 34);
  const lean = height * slant;
  const above = [];
  const below = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    above.push([lean * (1 - t) + (width - rough) * t + rough * 0.5 * (1 - t), rough * (1 + top(t * width))]);
    below.push([rough * 0.5 + (width - lean - rough) * t, height - rough * (1 + bottom(t * width))]);
  }
  return closedPath([...above, [width - rough * 0.4, height * 0.3], ...below.reverse(), [rough * 0.4, height * 0.7]]);
}
