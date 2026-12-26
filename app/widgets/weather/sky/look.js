/**
 * How a sky looks: which colors, how many clouds, what falls out of them.
 * Pure. The renderer (renderer.js) draws it and `backdrop` is its plain version,
 * on screen before the first frame and where there is no WebGL.
 *
 * Two things decide: the kind of weather and how high the sun stands. The height
 * is the real one for the place, so the card has its dawn when the place has.
 *
 * Text stands on all of it, so the gradient is dark enough for white letters
 * and the quieter ones between them (4.5 to 1) in every sky, see the tests. The
 * drawn sky is dark around the letters only.
 */
import { contrast, luminance } from '../../../utilities/contrast';

/** The kind of sky for a WMO weather code. */
export const skyKind = (code = 0) => {
  if (code >= 95) return 'thunder';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code >= 51 && code <= 57) return 'drizzle';
  if (code === 45 || code === 48) return 'fog';
  if (code === 3) return 'cloudy';
  if (code === 1 || code === 2) return 'partly';
  return 'clear';
};

// ── Colors ───────────────────────────────────────────────────────────────────

const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));

/** By the height of the sun: -1 deep night, 0 on the horizon, 1 at noon. */
const HOURS = [
  { at: -0.3, zenith: '#070d22', horizon: '#1c2b52', light: '#a9bdf0', power: 0.34, ridge: '#050a18' },
  { at: -0.08, zenith: '#16204a', horizon: '#6f5278', light: '#b98fb0', power: 0.45, ridge: '#0b1024' },
  { at: 0.06, zenith: '#28407c', horizon: '#d9814f', light: '#ff9a55', power: 1.15, ridge: '#1a1a30' },
  { at: 0.28, zenith: '#225a9f', horizon: '#93aebf', light: '#ffd9a0', power: 1.35, ridge: '#17293a' },
  { at: 0.6, zenith: '#164f97', horizon: '#5d9fd6', light: '#fff3dc', power: 1.5, ridge: '#143044' },
].map((hour) => ({ ...hour, ...Object.fromEntries(['zenith', 'horizon', 'light', 'ridge'].map((k) => [k, rgb(hour[k])])) }));

const hourAt = (height) => {
  const after = HOURS.findIndex((hour) => hour.at >= height);
  if (after === 0) return HOURS[0];
  if (after < 0) return HOURS.at(-1);
  const a = HOURS[after - 1];
  const b = HOURS[after];
  const t = (height - a.at) / (b.at - a.at);
  return {
    zenith: mix(a.zenith, b.zenith, t),
    horizon: mix(a.horizon, b.horizon, t),
    light: mix(a.light, b.light, t),
    ridge: mix(a.ridge, b.ridge, t),
    power: a.power + (b.power - a.power) * t,
  };
};

// What clouds make of it, by day and by night.
const GREY = { day: [rgb('#44536a'), rgb('#93a3b6')], night: [rgb('#0b0f1a'), rgb('#232b3d')] };

// ── Weather ──────────────────────────────────────────────────────────────────

/**
 * grey   how much of the blue is gone, 0 to 1
 * cover  how much of the sky the clouds take, thick and dense: their body
 * high   thin clouds far up, mist  between the hills, fog  everywhere
 * rain, snow  how much falls, glass  drops on the pane
 */
const NONE = { grey: 0, cover: 0, thick: 0.9, dense: 7, high: 0, mist: 0.15, fog: 0, rain: 0, snow: 0, glass: 0, storm: 0 };
const WEATHER = {
  clear: { high: 0.55 },
  partly: { cover: 0.5, thick: 0.8, dense: 11, high: 0.3 },
  cloudy: { grey: 0.72, cover: 0.64, thick: 0.9, dense: 8, mist: 0.35 },
  fog: { grey: 0.82, mist: 1, fog: 1 },
  drizzle: { grey: 0.78, cover: 0.7, dense: 5, mist: 0.55, rain: 0.35, glass: 0.45 },
  rain: { grey: 0.9, cover: 0.74, dense: 7, mist: 0.6, rain: 1, glass: 1 },
  snow: { grey: 0.7, cover: 0.68, dense: 4, mist: 0.6, snow: 1 },
  thunder: { grey: 1, cover: 0.76, thick: 1.2, dense: 9, mist: 0.5, rain: 0.9, glass: 0.8, storm: 1 },
};

const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const MONTH = 29.530588 * 86_400_000;
/** 0 new, 0.5 full, 1 new again. */
export const moonPhase = (now = Date.now()) => (((now - NEW_MOON) / MONTH) % 1 + 1) % 1;
const SLIVER = 0.09; // a new moon cannot be seen: the thinnest that can stands in for it

const DAY = 86_400_000;
/** Time from one clock time to another, always forward: far places have their sunset "before" sunrise. */
const after = (from, to) => (((to - from) % DAY) + DAY) % DAY;

/**
 * How high the sun stands: 1 at noon, 0 on the horizon, -1 deep in the night.
 * `times` are the { sunrise, sunset } of the place. Without them day and night do.
 */
export const sunHeight = (times, isDay, now = Date.now()) => {
  if (!times) return isDay ? 0.7 : -0.7;
  const day = after(times.sunrise, times.sunset);
  const since = after(times.sunrise, now);
  if (since <= day) return Math.sin((Math.PI * since) / day);
  return -clamp(Math.min(since - day, DAY - since) / (2.5 * 3_600_000));
};

/** Gusts in km/h hurry the clouds and tilt the rain. */
const windOf = (gust) => clamp(gust / 70, 0.12, 1);

export function skyLook({ code, height, gust = 0, now }) {
  const kind = skyKind(code);
  const weather = { ...NONE, ...WEATHER[kind] };
  const hour = hourAt(height);
  const day = clamp((height + 0.12) / 0.3);
  const grey = weather.grey * (0.72 + 0.28 * Math.min(1, Math.abs(height) * 3)); // some red comes through at dusk
  const [greyHigh, greyLow] = GREY.day.map((color, i) => mix(GREY.night[i], color, day));
  const darker = weather.storm ? 1.15 - 0.5 * day : 1; // by night there is nothing to take away
  return {
    ...weather,
    kind,
    height,
    day,
    wind: windOf(gust),
    moon: clamp(moonPhase(now), SLIVER, 1 - SLIVER),
    zenith: mix(hour.zenith, greyHigh, grey).map((v) => v * darker),
    horizon: mix(hour.horizon, greyLow, grey).map((v) => v * darker),
    ridge: mix(hour.ridge, mix(rgb('#080b12'), rgb('#1c2631'), day), weather.grey),
    light: hour.light,
    power: hour.power * (1 - 0.6 * weather.grey),
  };
}

const bytes = (color) => color.map((v) => Math.round(clamp(v) * 255));
const css = (color) => `rgb(${bytes(color).join(' ')})`;

const CEILING = 0.066; // luminance
/** A color no brighter than white letters allow. */
const dim = (color) => {
  const over = luminance(bytes(color)) / CEILING;
  return over > 1 ? color.map((v) => v * over ** (-1 / 2.2)) : color;
};

/** The same sky without clouds and hills, for CSS. */
export const backdrop = ({ zenith, horizon, ridge }) => {
  const stops = [zenith, mix(horizon, zenith, 0.25), mix(horizon, ridge, 0.7), ridge].map((color) => css(dim(color)));
  return `linear-gradient(${stops[0]}, ${stops[1]} 62%, ${stops[2]} 84%, ${stops[3]})`;
};

// ── A card with a color of its own ───────────────────────────────────────────

/**
 * In Solid and Retro the sky is a relief in the color of the card. `ink` and
 * `quiet` are what is written on it. Towards the ink it goes only as far as the
 * quiet words keep 4.5 to 1, and further where no words are. Away from it there is
 * more room, but a dark card stays apart from the `page` around it.
 * @returns {{ fill: number[], dark: number[], light: number[], open: { dark: number[], light: number[] }, lift: number }}
 *   0 to 1 each. `dark` and `light` are behind the words, `open` is for the rest.
 *   `lift`: a card that is almost white has nothing brighter, so more of the sky is dark
 */
export const skyTint = ({ fill, ink, quiet, page = '#000000' }) => {
  const [ground, letters, words] = [fill, ink, quiet].map(rgb);
  const reads = (share) => contrast(luminance(bytes(words)), luminance(bytes(mix(ground, letters, share)))) >= 4.5;
  let towards = 0.12;
  while (towards > 0 && !reads(towards)) towards -= 0.01;
  towards = Math.max(0, towards);
  const near = mix(ground, letters, towards);
  const bright = luminance(bytes(ground));
  const onDark = luminance(bytes(letters)) > bright;
  const far = mix(ground, letters, onDark ? 0.24 : towards + 0.12);
  const away = onDark ? mix(ground, rgb(page), 0.5) : mix(ground, [1, 1, 1], 0.62);
  return onDark
    ? { fill: ground, dark: away, light: near, open: { dark: away, light: far }, lift: 0 }
    : { fill: ground, dark: near, light: away, open: { dark: far, light: away }, lift: 0.26 * bright ** 3 };
};
