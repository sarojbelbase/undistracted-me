/**
 * The color behind a site's icon: the fill of a bookmark card and of the Focus
 * Mode tiles.
 *
 * An icon is one of three kinds and each gets a fill it stays readable on:
 *   plate   it paints its own background to the edge (X, Notion): the fill is
 *           that background, so the icon and its tile become one
 *   shape   one color with something else drawn on it (YouTube, Reddit): the fill
 *           is that color and only the drawing stays visible
 *   mark    a logo on nothing (GitHub, Google): its own color would hide it, so
 *           the fill is a pale tint of it or a deep one when the logo is light
 *
 * One pass over a 32 by 32 copy, with typed arrays that are kept: no object per
 * color and nothing to clean up. Pure except for that scratch space.
 *
 * @since 5.4.0
 */

/** The icon is read at this size. Smaller loses thin marks, larger costs more. */
export const READ_SIZE = 32;

const BINS = 512; // three bits for each channel
const RING = 2; // px at the edge that tell if there is a background
const SOLID = 128; // alpha from here counts as painted
const NEAR = 72; // colors closer than this are one color

const count = new Uint16Array(BINS);
const ring = new Uint16Array(BINS);
const sum = new Float64Array(BINS * 3);

const linear = (c) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
/** Relative luminance (WCAG 2.1), 0 to 1. */
const luminance = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const saturation = ([r, g, b]) => {
  const max = Math.max(r, g, b);
  return max === 0 ? 0 : (max - Math.min(r, g, b)) / max;
};
const mix = (a, b, share) => a.map((v, i) => v * share + b[i] * (1 - share));
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hex = (color) => `#${color.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const parse = (color) => [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));

const WHITE = [255, 255, 255];
const NIGHT = [22, 24, 29];

const topBin = (bins, score) => {
  let best = -1;
  let most = 0;
  for (let i = 0; i < BINS; i += 1) {
    if (!bins[i]) continue;
    const s = score ? score(i) : bins[i];
    if (s > most) { most = s; best = i; }
  }
  return best;
};
const mean = (bin) => [sum[bin * 3] / count[bin], sum[bin * 3 + 1] / count[bin], sum[bin * 3 + 2] / count[bin]];

/**
 * @param {Uint8ClampedArray} data RGBA pixels, `size` by `size`
 * @returns {string | null} '#rrggbb', null for an empty picture
 */
export function iconFill(data, size = READ_SIZE) {
  count.fill(0);
  ring.fill(0);
  sum.fill(0);
  let painted = 0;
  let edge = 0;
  let edgePainted = 0;
  for (let y = 0, i = 0; y < size; y += 1) {
    const nearY = y < RING || y >= size - RING;
    for (let x = 0; x < size; x += 1, i += 4) {
      const onEdge = nearY || x < RING || x >= size - RING;
      if (onEdge) edge += 1;
      if (data[i + 3] < SOLID) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const bin = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
      count[bin] += 1;
      sum[bin * 3] += r;
      sum[bin * 3 + 1] += g;
      sum[bin * 3 + 2] += b;
      painted += 1;
      if (onEdge) { ring[bin] += 1; edgePainted += 1; }
    }
  }
  if (!painted) return null;

  // The main color and what else there is to see on it.
  const main = topBin(count);
  const color = mean(main);
  let same = 0;
  let light = 0;
  let restLight = 0;
  for (let i = 0; i < BINS; i += 1) {
    if (!count[i]) continue;
    const c = mean(i);
    const y = luminance(c) * count[i];
    light += y;
    if (far(c, color) < NEAR) same += count[i];
    else restLight += y;
  }
  light /= painted;
  const rest = painted - same;
  const drawn = rest > painted * 0.04;

  // Plate. Rounded corners leave part of the edge empty. One whose drawing is cut
  // out of it is a mark: on its own color there would be nothing to see.
  if (edgePainted > edge * 0.55 && drawn) {
    const background = mean(topBin(ring));
    let covered = 0;
    let fill = [0, 0, 0];
    for (let i = 0; i < BINS; i += 1) { // a soft gradient is one background too
      if (!ring[i] || far(mean(i), background) >= NEAR) continue;
      covered += ring[i];
      fill = fill.map((v, k) => v + mean(i)[k] * ring[i]);
    }
    if (covered > edgePainted * 0.6) return hex(fill.map((v) => v / covered));
  }

  // Shape. The color is most of the icon and the drawing stands out on it.
  if (same > painted * 0.5 && drawn && contrast(restLight / rest, luminance(color)) >= 2) return hex(color);

  // Mark. Grey and many colors stay close to white, one color tints its fill.
  const hue = mean(topBin(count, (i) => count[i] * (saturation(mean(i)) + 0.04)));
  const tint = same > painted * 0.5 ? saturation(hue) : 0;
  const pale = mix(hue, WHITE, 0.04 + 0.1 * tint);
  if (contrast(light, luminance(pale)) >= 2.1) return hex(pale);
  return hex(mix(hue, NIGHT, 0.06 + 0.16 * tint));
}

/** Black or white text, whichever reads better on `fill`. */
export function inkOn(fill) {
  const y = luminance(parse(fill));
  return contrast(y, 1) >= contrast(y, luminance([17, 17, 17])) ? '#ffffff' : '#111111';
}
