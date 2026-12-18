/**
 * Adapt widget style: backdrop sampler.
 *
 * Same idea as Focus Mode's clock (FocusMode/hooks.js `useCenterOnDark`): look
 * at the pixels directly behind a thing and decide light or dark ink. Here the
 * "thing" is any widget card, and the work is done ONCE per background:
 *
 *   • A photo is decoded and drawn into a tiny luminance grid (cover-fit to the
 *     viewport aspect). Cached per url + aspect, so changing the background or
 *     resizing the window costs one 96px draw, never a per-frame read.
 *   • Orb and solid backgrounds are uniform: no pixels are read at all.
 *   • A widget asks `statsAt(rect)` only when its rect or the source changes.
 *     That is a few hundred float reads, no canvas access. The colour decision
 *     itself lives in adaptColor.js.
 */

import { apcaY, rgbToOklab, regionStats, flatStats, hexToRgb } from './adaptColor';

const GRID_W = 96;

/**
 * Percentile-weighted luminance blend (shared with Focus Mode's clock).
 * `sorted` is an ascending Float32Array of relative luminances (0..1).
 * p20 weighs most so text stays readable on the brightest patch too; a
 * complexity bias leans toward light ink on high-contrast regions.
 */
export function blendLuminance(sorted) {
  const n = sorted.length;
  if (!n) return 0.5;
  const p20 = sorted[Math.floor(n * 0.2)];
  const p50 = sorted[Math.floor(n * 0.5)];
  const p80 = sorted[Math.floor(n * 0.8)];
  const complexityBias = Math.min((p80 - p20) * 0.4, 0.1);
  return 0.35 * p20 + 0.45 * p50 + 0.2 * p80 - complexityBias;
}

/** Gamma-corrected sRGB (0..255 channels) to relative luminance. */
export const relLuminance = (r, g, b) =>
  0.2126 * (r / 255) ** 2.2 + 0.7152 * (g / 255) ** 2.2 + 0.0722 * (b / 255) ** 2.2;

// ── Source state ────────────────────────────────────────────────────────────
// kind 'flat': one colour (orb, solid, or dominant colour while a photo loads).
// kind 'grid': per-cell APCA Y + OKLab for the photo, cover-fit to the viewport.
let source = { kind: 'flat', stats: flatStats([18, 19, 27]) };
let version = 0;
let image = null; // decoded HTMLImageElement for the current photo
let imageUrl = null;
let gridCache = null; // { key, ys: Float32Array, labs: Float32Array, gh }
const listeners = new Set();

const emit = () => {
  version++;
  listeners.forEach((fn) => fn());
};

export const subscribeAdapt = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const getAdaptVersion = () => version;
/** Re-solve every widget without re-reading pixels (e.g. accent changed). */
export const refreshAdapt = () => emit();

function buildGrid() {
  if (!image) return null;
  const vw = window.innerWidth || 1;
  const vh = window.innerHeight || 1;
  const gh = Math.max(1, Math.round((GRID_W * vh) / vw));
  const key = `${imageUrl}|${GRID_W}x${gh}`;
  if (gridCache?.key === key) return gridCache;
  const canvas = document.createElement('canvas');
  canvas.width = GRID_W;
  canvas.height = gh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  // object-fit: cover, centered: same mapping the CSS background uses.
  const s = Math.max(GRID_W / image.naturalWidth, gh / image.naturalHeight);
  const dw = image.naturalWidth * s;
  const dh = image.naturalHeight * s;
  ctx.drawImage(image, (GRID_W - dw) / 2, (gh - dh) / 2, dw, dh);
  const px = ctx.getImageData(0, 0, GRID_W, gh).data; // throws if tainted
  const ys = new Float32Array(GRID_W * gh);
  const labs = new Float32Array(GRID_W * gh * 3);
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    ys[j] = apcaY(px[i], px[i + 1], px[i + 2]);
    const lab = rgbToOklab(px[i], px[i + 1], px[i + 2]);
    labs[j * 3] = lab.L;
    labs[j * 3 + 1] = lab.a;
    labs[j * 3 + 2] = lab.b;
  }
  gridCache = { key, ys, labs, gh };
  return gridCache;
}

let resizeTimer = 0;
const onResize = () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (source.kind === 'grid') {
      gridCache = null;
      try {
        buildGrid();
      } catch {
        /* keep the stale grid */
      }
    }
    emit();
  }, 150);
};
if (typeof window !== 'undefined') window.addEventListener('resize', onResize);

/**
 * Point the sampler at the current canvas background.
 * @param {{bgType:string, bgUrl?:string, bgColor?:string, bgRgb?:number[], isDark:boolean}} bg
 *   bgRgb: representative colour for flat backgrounds (orb / solid), if known.
 */
export function setAdaptSource({ bgType, bgUrl, bgColor, bgRgb, isDark }) {
  const isImage = (bgType === 'photo' || bgType === 'custom') && bgUrl;
  const fallback = bgRgb || (isDark ? [18, 19, 27] : [232, 234, 240]);
  if (!isImage) {
    image = null;
    imageUrl = null;
    source = { kind: 'flat', stats: flatStats(fallback) };
    emit();
    return () => {};
  }
  // Same photo already sampled: keep the pixel grid, no flat-colour flicker.
  if (image && imageUrl === bgUrl && gridCache?.key.startsWith(`${bgUrl}|`)) {
    try {
      buildGrid(); // cache hit, or a rebuild if the viewport changed
      source = { kind: 'grid' };
      emit();
      return () => {};
    } catch {
      /* fall through to the flat path */
    }
  }
  // Until pixels are read, use the photo's dominant colour, else a dark guess.
  source = { kind: 'flat', stats: flatStats(hexToRgb(bgColor) || [24, 25, 27]) };
  emit();
  let alive = true;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (!alive) return;
    image = img;
    imageUrl = bgUrl;
    try {
      buildGrid();
      source = { kind: 'grid' };
    } catch {
      /* tainted canvas: keep the dominant-colour fallback */
    }
    emit();
  };
  img.src = bgUrl;
  return () => {
    alive = false;
    img.onload = null;
  };
}

/** Backdrop statistics (see adaptColor.regionStats) behind a viewport rect. */
export function statsAt(rect) {
  if (source.kind !== 'grid' || !gridCache) return source.stats ?? flatStats([24, 25, 27]);
  const { ys, labs, gh } = gridCache;
  const vw = window.innerWidth || 1;
  const vh = window.innerHeight || 1;
  const x0 = Math.max(0, Math.floor((rect.left / vw) * GRID_W));
  const x1 = Math.min(GRID_W, Math.ceil((rect.right / vw) * GRID_W));
  const y0 = Math.max(0, Math.floor((rect.top / vh) * gh));
  const y1 = Math.min(gh, Math.ceil((rect.bottom / vh) * gh));
  if (x1 <= x0 || y1 <= y0) return source.stats ?? flatStats([24, 25, 27]);
  const n = (x1 - x0) * (y1 - y0);
  const rys = new Float32Array(n);
  const rlabs = new Float32Array(n * 3);
  let k = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const j = y * GRID_W + x;
      rys[k] = ys[j];
      rlabs[k * 3] = labs[j * 3];
      rlabs[k * 3 + 1] = labs[j * 3 + 1];
      rlabs[k * 3 + 2] = labs[j * 3 + 2];
      k++;
    }
  }
  return regionStats(rys, rlabs);
}
