/**
 * A small frosted copy (480 px wide, about 12 KB) of the last few backgrounds.
 *
 * It is made once per picture: in the glass style every card paints its own part
 * of it (components/wallpaper/glass.js). A live
 * `backdrop-filter` blurs the page again for every card and keeps a layer for
 * each; this keeps one picture for all.
 */
const KEY = 'um_photo_looks';
const KEEP = 6;
const WIDTH = 480;
const TINY = 32;
/** About 6 px on a laptop screen: shapes stay, detail goes. */
const FROST = 'blur(2px) saturate(1.5)';

const read = () => {
  try {
    const looks = JSON.parse(localStorage.getItem(KEY) || '{}');
    return looks && typeof looks === 'object' ? looks : {};
  } catch {
    return {};
  }
};

/**
 * @returns {{ src: string, tiny: string, low: number, high: number } | '' | null}
 *   `tiny`: 32 px wide in the photo's own colors, for Focus Mode to read.
 *   `low` and `high`: how dark and how bright the copy gets, 0 to 1. '' for a
 *   picture its site does not let us read, null when there is none yet.
 */
export const lookOf = (url) => read()[url] ?? null;

const draw = (img, width) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.max(1, Math.round((width * img.naturalHeight) / img.naturalWidth));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
};

/** The darkest and the brightest part, without the odd star or shadow. */
function range(canvas) {
  const small = document.createElement('canvas');
  small.width = 32;
  small.height = 20;
  const ctx = small.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, small.width, small.height);
  const { data } = ctx.getImageData(0, 0, small.width, small.height);
  const light = [];
  for (let i = 0; i < data.length; i += 4) {
    light.push((0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255);
  }
  light.sort((a, b) => a - b);
  const at = (part) => Math.round(light[Math.floor(part * (light.length - 1))] * 100) / 100;
  return { low: at(0.05), high: at(0.95) };
}

/** Keep a look of `img`, which has loaded. */
export function rememberLook(url, img) {
  const looks = read();
  // '' is looked at again: it may have been readable only by address back then.
  if (looks[url] || !img.naturalWidth) return;
  delete looks[url];
  let look = '';
  try {
    // Drawn sharp first: blurring alone leaves the edges half see-through.
    const { canvas, ctx } = draw(img, WIDTH);
    ctx.filter = FROST;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    look = {
      src: canvas.toDataURL('image/webp', 0.85),
      tiny: draw(img, TINY).canvas.toDataURL('image/webp', 0.6),
      ...range(canvas),
    };
  } catch { /* another site's picture */ }
  try {
    const kept = [...Object.entries(looks), [url, look]].slice(-KEEP);
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch { /* storage is full */ }
}
