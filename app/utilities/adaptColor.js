/**
 * Adapt widget style: colour engine (pure functions, no DOM).
 *
 * Replaces the single luminance threshold with the approach modern systems use
 * for text over wallpapers:
 *
 *   • Perceptual contrast: APCA (the WCAG 3 candidate) instead of a raw
 *     luminance cut. APCA is polarity aware: light-on-dark and dark-on-light
 *     need different lightness gaps, which a single threshold cannot express.
 *   • Tinted ink, not black or white: like Material You's tonal palettes, every
 *     ink tier keeps the backdrop's hue at low chroma and is placed at the
 *     lightness that meets an APCA target. Text looks like it belongs to the
 *     photo while still reading cleanly.
 *   • Worst-case aware: the region's bright (p95) and dark (p5) patches are
 *     considered, not only the average. When no ink can reach the target
 *     (busy sky + rock), a soft scrim tinted from the backdrop is raised just
 *     enough to make up the deficit, as iOS and Android lock screens do.
 *   • Accent kept on-brand: the user's accent keeps its hue and chroma; only
 *     its lightness moves until it clears its own contrast target.
 *
 * Colour spaces: OKLab / OKLCH (Björn Ottosson) for perceptual edits, APCA
 * screen luminance (sRGB ^2.4) for contrast. APCA constants: SAPC 0.0.98G-4g,
 * Myndex/apca-w3.
 */

// ── sRGB <-> OKLab ──────────────────────────────────────────────────────────

const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** sRGB channels 0..255 -> OKLab {L,a,b}. */
export function rgbToOklab(r, g, b) {
  const lr = toLinear(r / 255);
  const lg = toLinear(g / 255);
  const lb = toLinear(b / 255);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

/** OKLab -> linear sRGB (unclamped). */
function oklabToLinear(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (rgb) => rgb.every((c) => c >= -1e-4 && c <= 1 + 1e-4);

/**
 * OKLCH -> sRGB 0..255, reducing chroma until the colour is displayable
 * (keeps lightness and hue, which is what contrast depends on).
 */
export function oklchToRgb(L, C, h) {
  let c = C;
  let lin = oklabToLinear(L, c * Math.cos(h), c * Math.sin(h));
  for (let i = 0; i < 12 && !inGamut(lin); i++) {
    c *= 0.7;
    lin = oklabToLinear(L, c * Math.cos(h), c * Math.sin(h));
  }
  return lin.map((v) => Math.round(Math.min(1, Math.max(0, toGamma(Math.min(1, Math.max(0, v))))) * 255));
}

export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// ── APCA ────────────────────────────────────────────────────────────────────

/** APCA screen luminance Y from sRGB 0..255. */
export const apcaY = (r, g, b) =>
  0.2126729 * (r / 255) ** 2.4 + 0.7151522 * (g / 255) ** 2.4 + 0.072175 * (b / 255) ** 2.4;

/**
 * APCA lightness contrast Lc (SAPC 0.0.98G-4g). Positive = dark text on light
 * background, negative = light text on dark. Magnitude ~0..108.
 */
export function apcaLc(txtY, bgY) {
  const clamp = (y) => (y > 0.022 ? y : y + (0.022 - y) ** 1.414);
  const t = clamp(txtY);
  const bg = clamp(bgY);
  if (Math.abs(bg - t) < 0.0005) return 0;
  if (bg > t) {
    const sapc = (bg ** 0.56 - t ** 0.57) * 1.14;
    return sapc < 0.1 ? 0 : (sapc - 0.027) * 100;
  }
  const sapc = (bg ** 0.65 - t ** 0.62) * 1.14;
  return sapc > -0.1 ? 0 : (sapc + 0.027) * 100;
}

// ── Region statistics ───────────────────────────────────────────────────────

/**
 * Summarise a backdrop region from per-cell samples.
 * @param {Float32Array} ys   APCA Y per cell
 * @param {Float32Array} labs OKLab per cell, interleaved L,a,b
 */
export function regionStats(ys, labs) {
  const n = ys.length;
  if (!n) return null;
  const sorted = Float32Array.from(ys).sort();
  const pick = (p) => sorted[Math.min(n - 1, Math.floor(n * p))];
  let a = 0;
  let b = 0;
  let L = 0;
  for (let i = 0; i < n; i++) {
    L += labs[i * 3];
    a += labs[i * 3 + 1];
    b += labs[i * 3 + 2];
  }
  a /= n;
  b /= n;
  return {
    yLo: pick(0.05),
    yMid: pick(0.5),
    yHi: pick(0.95),
    L: L / n,
    C: Math.hypot(a, b),
    h: Math.atan2(b, a),
  };
}

/** Stats for a flat colour (orb / solid / dominant-colour fallback). */
export function flatStats(rgb) {
  const y = apcaY(...rgb);
  const { L, a, b } = rgbToOklab(...rgb);
  return { yLo: y, yMid: y, yHi: y, L, C: Math.hypot(a, b), h: Math.atan2(b, a) };
}

// ── Ink solving ─────────────────────────────────────────────────────────────

// APCA targets per ink tier (APCA guidance: 90 preferred body, 75 minimum body,
// 60 content text, 45 large text, 30 placeholder/disabled floor).
const TIER_LC = [88, 80, 72, 64, 56, 48];
// Ink chroma as a share of the backdrop chroma, per tier (secondary text is
// tinted a little more, as in Material's on-surface vs on-surface-variant).
const TIER_TINT = [0.35, 0.45, 0.55, 0.65, 0.7, 0.75];
const MAX_INK_C = 0.085;
// White text + halo survives patches black text cannot (no halo for dark ink
// on a dark patch), so light ink wins ties by this many Lc.
const LIGHT_BIAS = 3;
const SWITCH_MARGIN = 10;

const ySrgb = (rgb) => apcaY(rgb[0], rgb[1], rgb[2]);

/** Lightness in OKLCH (fixed C, h) that just reaches |Lc| >= target vs bgY. */
function solveL(target, bgY, light, C, h) {
  let lo = light ? 0.35 : 0.06;
  let hi = light ? 1 : 0.7;
  const lcAt = (L) => Math.abs(apcaLc(ySrgb(oklchToRgb(L, C, h)), bgY));
  const extreme = light ? hi : lo;
  if (lcAt(extreme) < target) return extreme; // unreachable: clamp to extreme
  // Contrast grows toward the extreme; search the L closest to the backdrop.
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    const ok = lcAt(mid) >= target;
    if (light) {
      if (ok) hi = mid;
      else lo = mid;
    } else if (ok) lo = mid;
    else hi = mid;
  }
  return light ? hi : lo;
}

/**
 * Decide the ink for a region.
 * @returns {{ polarity:'light'|'dark', inks:number[][], score:number, scrim:number, halo:number,
 *            scrimRgb:number[], tintRgb:number[] }}
 */
export function solveInk(stats, prevPolarity) {
  const { yLo, yMid, yHi, C, h } = stats;
  // Reference backdrop per polarity: halfway between the median and the worst
  // patch for that ink (bright patches hurt light ink, dark patches dark ink).
  const refLight = (yMid + yHi) / 2;
  const refDark = (yMid + yLo) / 2;
  // Backdrop chroma, floored so near-grey photos still get a whisper of hue.
  const tint = Math.min(Math.max(C, 0.02), 0.14);
  const lcLight = Math.abs(apcaLc(ySrgb(oklchToRgb(1, tint * TIER_TINT[0], h)), refLight)) + LIGHT_BIAS;
  const lcDark = Math.abs(apcaLc(ySrgb(oklchToRgb(0.06, tint * TIER_TINT[0], h)), refDark));

  let polarity = lcLight >= lcDark ? 'light' : 'dark';
  if (prevPolarity && prevPolarity !== polarity) {
    const gain = polarity === 'light' ? lcLight - lcDark : lcDark - lcLight;
    if (gain < SWITCH_MARGIN) polarity = prevPolarity;
  }
  const light = polarity === 'light';
  const ref = light ? refLight : refDark;
  const worst = light ? yHi : yLo;

  const inks = TIER_LC.map((target, i) => {
    const c = Math.min(MAX_INK_C, tint * TIER_TINT[i]);
    return oklchToRgb(solveL(target, ref, light, c, h), c, h);
  });

  // Scrim: how far the primary ink falls short of a readable body target on
  // the worst patch. 0 = clean backdrop, 1 = needs the full scrim.
  // Also checks the reference backdrop: a region can be uniformly mid-tone
  // (no single bad patch) and still be too close to either ink.
  const y1 = ySrgb(inks[0]);
  const worstLc = Math.abs(apcaLc(y1, worst));
  const refLc = Math.abs(apcaLc(y1, ref));
  const scrim = Math.max(0, Math.min(1, Math.max((80 - worstLc) / 50, (88 - refLc) / 35)));
  // Halo grows with the spread between bright and dark patches (busyness).
  const spread = yHi ** 0.6 - yLo ** 0.6;
  const halo = Math.max(0, Math.min(1, spread * 1.6 + scrim * 0.5));
  const scrimRgb = oklchToRgb(light ? 0.16 : 0.97, Math.min(tint, 0.05), h);
  return { polarity, inks, score: light ? lcLight : lcDark, scrim, halo, scrimRgb };
}

/**
 * Keep the accent's hue and chroma; move its lightness until it clears
 * `target` Lc against the backdrop. Returns rgb + a readable foreground for
 * filled accent chips.
 */
export function solveAccent(accentRgb, stats, polarity, target = 60) {
  const { L, a, b } = rgbToOklab(...accentRgb);
  const C = Math.hypot(a, b);
  const h = Math.atan2(b, a);
  const light = polarity === 'light';
  const bgY = light ? (stats.yMid + stats.yHi) / 2 : (stats.yMid + stats.yLo) / 2;
  const cur = Math.abs(apcaLc(ySrgb(accentRgb), bgY));
  const rgb = cur >= target ? accentRgb : oklchToRgb(solveL(target, bgY, light, C, h), C, h);
  // Text on a filled accent: whichever of white / near-black reads better.
  const ay = ySrgb(rgb);
  const fg = Math.abs(apcaLc(1, ay)) >= Math.abs(apcaLc(0.0005, ay)) ? [255, 255, 255] : [17, 17, 17];
  return { rgb, fg };
}
