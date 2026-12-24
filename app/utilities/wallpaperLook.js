/**
 * A tiny blurred copy (32 px wide, under 1 KB) of the last few backgrounds, kept
 * where the first paint can read it. A new tab starts with it instead of an
 * empty page while the photo itself is read and decoded.
 */
const KEY = 'um_photo_looks';
const KEEP = 6;
const WIDTH = 32;

const read = () => {
  try {
    const looks = JSON.parse(localStorage.getItem(KEY) || '{}');
    return looks && typeof looks === 'object' ? looks : {};
  } catch {
    return {};
  }
};

/** @returns {string | null} a data: address, or '' for a picture its site does not let us read */
export const lookOf = (url) => read()[url] ?? null;

/** Keep a look of `img`, which has loaded. */
export function rememberLook(url, img) {
  const looks = read();
  if (url in looks || !img.naturalWidth) return;
  let look = '';
  try {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = Math.max(1, Math.round((WIDTH * img.naturalHeight) / img.naturalWidth));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    look = canvas.toDataURL('image/webp', 0.6);
  } catch { /* another site's picture */ }
  try {
    const kept = [...Object.entries(looks), [url, look]].slice(-KEEP);
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch { /* storage is full */ }
}
