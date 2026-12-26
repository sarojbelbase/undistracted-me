/**
 * Retro: flat blocks of twelve old print colors with black or white on them.
 *
 * Every widget is one block of one color. What is on it, text, icons, bars and
 * dots, is a single ink: black or white, whichever reads better. Words are the
 * ink itself. Only what is meant to stay back (a placeholder, a day of another
 * month) is mixed with the block, and that keeps 4.5 to 1 too.
 *
 * A widget gets its color from its type, so a new grid is already mixed, or from
 * the person who picks one in the widget's own menu (Color). These colors are for
 * the blocks only: what is on or picked has the accent of the settings.
 *
 * Pure: no React, no DOM.
 *
 * @since 5.4.0
 */
import { contrast, luminance } from '../utilities/contrast';

/** The twelve, in the order of the swatches. */
export const RETRO_COLORS = Object.freeze([
  { id: 'blush', name: 'Blush', hex: '#f2cfc9' },
  { id: 'rose', name: 'Rose', hex: '#dea2a6' },
  { id: 'coral', name: 'Coral', hex: '#dd785b' },
  { id: 'apricot', name: 'Apricot', hex: '#ea994d' },
  { id: 'mustard', name: 'Mustard', hex: '#efd353' },
  { id: 'olive', name: 'Olive', hex: '#c4c66a' },
  { id: 'sage', name: 'Sage', hex: '#b8caa5' },
  { id: 'mint', name: 'Mint', hex: '#b4d8d4' },
  { id: 'teal', name: 'Teal', hex: '#80a4aa' },
  { id: 'lilac', name: 'Lilac', hex: '#d2cbe3' },
  { id: 'plum', name: 'Plum', hex: '#a299b8' },
  { id: 'sand', name: 'Sand', hex: '#c4b28e' },
]);

export const RETRO_BLACK = '#141312';
export const RETRO_WHITE = '#ffffff';

/** For one widget there is black and white too, the two inks the other way round. */
export const RETRO_TILES = Object.freeze([
  ...RETRO_COLORS,
  { id: 'black', name: 'Black', hex: RETRO_BLACK },
  { id: 'white', name: 'White', hex: RETRO_WHITE },
]);

export const retroColor = (id) => RETRO_COLORS.find((c) => c.id === id) ?? null;

const parse = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const blend = (a, b, share) => a.map((v, i) => v * share + b[i] * (1 - share));
const ratio = (a, b) => contrast(luminance(a), luminance(b));

/** Black or white, whichever reads better on `fill`. */
export const retroInk = (fill) => {
  const under = parse(fill);
  return ratio(parse(RETRO_BLACK), under) >= ratio(parse(RETRO_WHITE), under) ? RETRO_BLACK : RETRO_WHITE;
};

/** What is written on the ink itself: the other one of the two. */
const otherInk = (ink) => (ink === RETRO_BLACK ? RETRO_WHITE : RETRO_BLACK);

const AA = 4.5;

/** The least of the ink on `under`, from `from` up, that keeps `least` to 1 on `ground`. */
const shareFor = (least, ink, under, ground, from) => {
  let share = from;
  while (share < 1 && ratio(blend(ink, under, share), ground) < least + 0.05) share += 0.02;
  return Math.min(1, share);
};

const inkCache = new Map();

/**
 * The inks and flat steps on one block.
 * @param {string} fill '#rrggbb'
 */
export function inksOn(fill) {
  if (inkCache.has(fill)) return inkCache.get(fill);
  const under = parse(fill);
  const inkHex = retroInk(fill);
  const ink = parse(inkHex);
  const step = (share) => toHex(blend(ink, under, share));
  // Quiet text also stands on a hovered row, so it is measured there.
  const quiet = shareFor(AA, ink, under, blend(ink, under, 0.1), 0.84);
  const inks = Object.freeze({
    ink: inkHex,
    muted: toHex(blend(ink, under, quiet)),
    soft: step(0.08),
    raised: step(0.1),
    strong: step(0.18),
    line: step(0.24),
    // The edge of a field is no text: 3 to 1 is enough.
    edge: step(shareFor(3, ink, under, under, 0.5)),
  });
  inkCache.set(fill, inks);
  return inks;
}

/** One ink for everything that is a color in the other styles (theme/mono.js). */
export const monoVars = (ink, soft) => ({
  '--w-mono': ink,
  '--w-on-mono': otherInk(ink),
  '--w-mono-rgb': parse(ink).join(' '),
  '--w-mono-soft': soft,
});

const cardCache = new Map();

/**
 * CSS variables for one card and all that is in it. The same object every time,
 * so a card that renders again changes nothing.
 * @param {string} fill '#rrggbb'
 */
export function retroCardVars(fill) {
  if (cardCache.has(fill)) return cardCache.get(fill);
  const t = inksOn(fill);
  const onInk = otherInk(t.ink);
  const vars = Object.freeze({
    '--card-bg': fill,
    '--w-ink-1': t.ink,
    '--w-ink-2': t.ink,
    '--w-ink-3': t.ink,
    '--w-ink-4': t.ink,
    '--w-ink-5': t.ink,
    '--w-ink-6': t.muted,
    '--w-surface': t.soft,
    '--w-surface-2': t.raised,
    '--w-surface-3': t.strong,
    '--w-border': t.line,
    '--w-divider': t.strong,
    '--card-border': t.line,
    '--input-border': t.edge,
    '--panel-bg': t.soft,
    ...monoVars(t.ink, t.raised),
    '--w-mono-bg': fill,
    // What is still to come, next to what is done: a dot, the rest of a bar.
    '--w-idle': t.line,
    '--w-accent-shade': '0',
    '--w-accent': t.ink,
    '--w-accent-fg': onInk,
    '--w-accent-rgb': parse(t.ink).join(','),
    '--w-on-solid': onInk,
    '--w-pick': t.ink,
    '--w-pick-fg': onInk,
    '--w-danger': t.ink,
    '--w-danger-bg': t.raised,
    '--w-danger-border': t.line,
    '--w-success': t.ink,
    '--w-success-bg': t.raised,
    '--w-success-border': t.line,
    '--w-sunrise': t.ink,
    '--w-sunset': t.ink,
  });
  cardCache.set(fill, vars);
  return vars;
}

// Picked by hand so that widgets that often sit side by side differ, and so that
// a color says something where it can: money is green paper, sums are sand.
const BY_TYPE = Object.freeze({
  clock: 'mustard',
  dateToday: 'coral',
  progress: 'mint',
  countdown: 'rose',
  events: 'lilac',
  calendar: 'blush',
  pomodoro: 'coral',
  notes: 'mustard',
  weather: 'teal',
  quickAccess: 'sage',
  media: 'plum',
  stock: 'olive',
  occasions: 'rose',
  dailys: 'apricot',
  rss: 'sand',
  expense: 'sage',
  pocket: 'mint',
  tasks: 'apricot',
  watcher: 'lilac',
  subscriptions: 'teal',
  // Focus Mode's search bar has no widget.
  search: 'sand',
});

/** The same name gives the same color, on every device. */
const pick = (text) => {
  let sum = 0;
  for (const ch of String(text)) sum = (sum * 31 + ch.codePointAt(0)) >>> 0;
  return RETRO_COLORS[sum % RETRO_COLORS.length];
};

/**
 * The color of a widget.
 * @param {string} type      widget type
 * @param {string} [chosen]  an id from RETRO_TILES, empty for the automatic one
 * @param {string} [name]    what tells several of one type apart: a bookmark's address
 */
export const retroFill = (type, chosen, name) => {
  const own = chosen ? RETRO_TILES.find((c) => c.id === chosen) : null;
  if (own) return own.hex;
  if (BY_TYPE[type] && !name) return retroColor(BY_TYPE[type]).hex;
  return pick(name ?? type).hex;
};

/** What is picked or switched on outside the cards: the accent, in black or white. */
export const pickVars = (accent) => ({ '--w-pick': accent, '--w-pick-fg': retroInk(accent) });

const fmCache = new Map();

/** One Focus Mode panel in one color: the --fm-* names for the same inks. */
export function retroPanelVars(fill) {
  if (fmCache.has(fill)) return fmCache.get(fill);
  const t = inksOn(fill);
  const vars = Object.freeze({
    ...retroCardVars(fill),
    '--fm-card-bg': fill,
    '--fm-card-border': 'transparent',
    '--fm-surface': t.raised,
    '--fm-surface-2': t.strong,
    '--fm-border': t.line,
    '--fm-divider': t.strong,
    '--fm-section-bg': t.soft,
    '--fm-section-border': 'transparent',
    '--fm-ink-1': t.ink,
    '--fm-ink-2': t.ink,
    '--fm-ink-3': t.ink,
    '--fm-ink-4': t.muted,
    '--fm-icon-stroke': t.ink,
    '--fm-icon-stroke-muted': t.ink,
    '--fm-close-bg': t.raised,
    '--fm-close-bg-hover': t.strong,
    '--fm-close-border': 'transparent',
    '--fm-close-color': t.ink,
    '--fm-spinner-ring': t.line,
    '--fm-spinner-active': t.ink,
    '--fm-toggle-off-bg': t.strong,
    '--fm-success': t.ink,
    '--fm-success-bg': t.raised,
    '--fm-success-border': t.line,
    '--fm-success-dot': t.ink,
    '--fm-danger': t.ink,
    '--fm-danger-bg': t.raised,
    '--fm-danger-border': t.line,
    '--fm-danger-hover-bg': t.strong,
    '--fm-pill-bg': fill,
    '--fm-pill-bg-focused': fill,
    '--fm-pill-border': 'transparent',
    '--fm-pill-border-focused': t.edge,
    '--fm-pill-ink': t.ink,
    '--fm-pill-placeholder': t.muted,
    '--fm-popover-bg': fill,
    '--fm-popover-border': 'transparent',
    '--fm-stock-up': t.ink,
    '--fm-stock-up-bg': t.raised,
    '--fm-stock-down': t.ink,
    '--fm-stock-down-bg': t.raised,
  });
  fmCache.set(fill, vars);
  return vars;
}
