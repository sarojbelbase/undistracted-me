/**
 * The glass style: one frosted picture behind every card.
 *
 * `background-attachment: fixed` with `cover` puts the picture exactly where the
 * wallpaper is, so each card shows its own part of it, also while it is dragged
 * or scrolled, with no script and no live blur. The color over it is baked into
 * the same background, strong enough for the text on it to stay readable.
 *
 * iPadOS and iOS ignore `fixed` and would draw the whole picture inside every
 * card. There the cards get the color alone and the wallpaper shows through it.
 *
 *   --glass-pic  cards. None on motion: that has no detail to hide, and it moves
 *   --glass-src  the picture alone, for what brings its own color
 *   --glass-bar  bars that other things scroll under, so never see-through
 */
const DARK = { color: '30 30 34', tone: 0.12 };
const FOCUS = { color: '14 14 18', tone: 0.06 };
const LIGHT = { color: '255 255 255', tone: 1 };
/** The brightest a dark card may get, the darkest a light one may. */
const DARK_MAX = 0.36;
const LIGHT_MIN = 0.78;

const clamp = (min, value, max) => Math.min(max, Math.max(min, value));

/** How much color it takes to bring the picture within reach of the text. */
export function strength(tint, { low, high } = { low: 0, high: 1 }) {
  const enough = tint === LIGHT
    ? clamp(0.5, (LIGHT_MIN - low) / Math.max(0.01, 1 - low), 0.8)
    : clamp(0.4, (high - DARK_MAX) / Math.max(0.01, high - tint.tone), 0.8);
  return Math.round(enough * 100) / 100;
}

const flat = (color) => `linear-gradient(${color}, ${color})`;

/** An iPad calls itself a Mac, but no Mac has a touch screen. */
const ignoresFixed = () => /iP(ad|hone|od)/.test(navigator.userAgent)
  || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/**
 * @param {{ kind: string, src?: string }} layer what is on screen
 * @param {{ src: string, low: number, high: number } | '' | null} look see lookOf
 * @param {{ view: 'canvas' | 'focus', isDark: boolean, solid: string, page: string }} on
 */
export function glassVars(layer, look, { view, isDark, solid, page }) {
  const focus = view === 'focus';
  const tint = focus ? FOCUS : isDark ? DARK : LIGHT;
  const over = (alpha) => flat(`rgb(${tint.color} / ${alpha})`);
  const src = look?.src || layer.src;
  if (layer.kind === 'orb') return { src: 'none', pic: 'none', bar: `${over(0.4)}, ${flat(page)}` };
  if (layer.kind === 'solid' || !src) return { src: 'none', pic: 'none', bar: `${over(isDark && !focus ? 0.4 : 0.5)}, ${flat(solid)}` };
  const color = over(strength(tint, look || undefined));
  if (ignoresFixed()) return { src: 'none', pic: color, bar: `${color}, ${flat(solid)}` };
  const pic = `${color}, url("${src}")`;
  return { src: `url("${src}")`, pic, bar: pic };
}
