/**
 * Theme palettes: the Theme background (Settings, Appearance, Background).
 *
 * A palette repaints the whole page, not only what is behind it: the ground,
 * the cards, the ink and the accent, on the widgets page and in Focus Mode. It
 * is a background choice ({ type: 'theme', palette: '<id>' } in `canvasBg`), so
 * one setting covers both views, as the other backgrounds do.
 *
 * Each palette has a light and a dark tone, so Light, Dark and Auto keep working.
 * Focus Mode always draws on a dark ground, so it takes the dark tone.
 *
 * The colors are the palettes' own published values, except some dark grounds,
 * a step darker so the cards stand out. Carbon, Mono and Terminal are ours:
 * graphite with teal, black with white and a green screen. Where a palette's
 * accent fails 4.5:1 against the text it carries, the accent is a darker step of
 * the same hue (noted beside it), so buttons stay readable.
 *
 * Pure: no React, no DOM.
 *
 * @since 5.4.0
 */

// Fields of a tone:
//   ground    the page itself
//   surface   cards, menus and dialogs
//   surface2  a raised part inside a card, hovers
//   border    hairlines and card outlines
//   ink       main text
//   sub       secondary text
//   muted     captions and decorative text
//   accent    buttons, links, progress, picked state
//   accentFg  text on the accent
export const PALETTES = Object.freeze([
  {
    id: 'nord',
    name: 'Nord',
    light: { ground: '#e5e9f0', surface: '#eceff4', surface2: '#f4f6f9', border: '#d8dee9', ink: '#2e3440', sub: '#3b4252', muted: '#4c566a', accent: '#4c6a92', accentFg: '#ffffff' }, // accent: frost 5e81ac one step darker
    dark: { ground: '#2e3440', surface: '#3b4252', surface2: '#434c5e', border: '#4c566a', ink: '#eceff4', sub: '#d8dee9', muted: '#a3abbd', accent: '#88c0d0', accentFg: '#2e3440' },
  },
  {
    id: 'carbon',
    name: 'Carbon',
    light: { ground: '#e6e9ea', surface: '#f6f7f7', surface2: '#ffffff', border: '#d2d7d9', ink: '#222526', sub: '#434a4d', muted: '#626a6e', accent: '#0b6f69', accentFg: '#ffffff' },
    dark: { ground: '#17191a', surface: '#2a2f31', surface2: '#353b3e', border: '#454d51', ink: '#e6e9ea', sub: '#c3c9cb', muted: '#969fa3', accent: '#3fd0c9', accentFg: '#0f1f1f' },
  },
  {
    id: 'mono',
    name: 'Mono',
    light: { ground: '#ededeb', surface: '#fafaf9', surface2: '#ffffff', border: '#d6d6d3', ink: '#1a1a1a', sub: '#444444', muted: '#696969', accent: '#1f1f1f', accentFg: '#ffffff' },
    dark: { ground: '#0a0a0a', surface: '#1e1e1e', surface2: '#2a2a2a', border: '#3d3d3d', ink: '#f2f2f2', sub: '#cfcfcf', muted: '#9b9b9b', accent: '#ededed', accentFg: '#141414' },
  },
  {
    id: 'catppuccin',
    name: 'Catppuccin',
    light: { ground: '#e6e9ef', surface: '#eff1f5', surface2: '#f6f7fa', border: '#ccd0da', ink: '#4c4f69', sub: '#5c5f77', muted: '#6c6f85', accent: '#8839ef', accentFg: '#ffffff' },
    dark: { ground: '#1e1e2e', surface: '#313244', surface2: '#45475a', border: '#585b70', ink: '#cdd6f4', sub: '#bac2de', muted: '#a6adc8', accent: '#cba6f7', accentFg: '#11111b' },
  },
  {
    id: 'rose-pine',
    name: 'Rosé Pine',
    light: { ground: '#f2e9e1', surface: '#fffaf3', surface2: '#faf4ed', border: '#dfdad9', ink: '#575279', sub: '#635e85', muted: '#797593', accent: '#a3566c', accentFg: '#ffffff' }, // accent: love b4637a one step darker
    dark: { ground: '#191724', surface: '#1f1d2e', surface2: '#26233a', border: '#403d52', ink: '#e0def4', sub: '#c4c0dc', muted: '#908caa', accent: '#ebbcba', accentFg: '#191724' },
  },
  {
    id: 'dracula',
    name: 'Dracula',
    light: { ground: '#f3eedb', surface: '#fffbeb', surface2: '#fffdf5', border: '#dedccf', ink: '#1f1f1f', sub: '#3f3c30', muted: '#6c664b', accent: '#a3144d', accentFg: '#ffffff' },
    dark: { ground: '#191a21', surface: '#282a36', surface2: '#343746', border: '#44475a', ink: '#f8f8f2', sub: '#d9dae6', muted: '#9fa8cc', accent: '#ff79c6', accentFg: '#191a21' },
  },
  {
    id: 'tokyo-night',
    name: 'Tokyo Night',
    light: { ground: '#e1e2e7', surface: '#eceef3', surface2: '#f4f5f8', border: '#c4c8da', ink: '#343b58', sub: '#40466a', muted: '#565a6e', accent: '#2a5fb8', accentFg: '#ffffff' }, // accent: day blue 2e7de9 one step darker
    dark: { ground: '#1a1b26', surface: '#24283b', surface2: '#292e42', border: '#3b4261', ink: '#c0caf5', sub: '#a9b1d6', muted: '#8189b5', accent: '#7aa2f7', accentFg: '#1a1b26' },
  },
  {
    id: 'everforest',
    name: 'Everforest',
    light: { ground: '#f4f0d9', surface: '#fdf6e3', surface2: '#fffbef', border: '#e0dcc7', ink: '#4b5a62', sub: '#5c6a72', muted: '#66747c', accent: '#5f7a12', accentFg: '#ffffff' }, // accent: green 8da101 two steps darker
    dark: { ground: '#2d353b', surface: '#343f44', surface2: '#3d484d', border: '#475258', ink: '#d3c6aa', sub: '#c5bba1', muted: '#9da9a0', accent: '#a7c080', accentFg: '#2d353b' },
  },
  {
    id: 'monokai',
    name: 'Monokai',
    light: { ground: '#efe7e4', surface: '#faf4f2', surface2: '#fffbfa', border: '#ddd3d0', ink: '#29242a', sub: '#4a434c', muted: '#706b6e', accent: '#4d7000', accentFg: '#ffffff' }, // accent: green a6e22e, far darker
    dark: { ground: '#161711', surface: '#2a2b25', surface2: '#37382f', border: '#49483e', ink: '#f8f8f2', sub: '#d6d6ca', muted: '#a59f85', accent: '#a6e22e', accentFg: '#1e1f1a' },
  },
  {
    id: 'terminal',
    name: 'Terminal',
    light: { ground: '#e3ebe0', surface: '#f3f8f0', surface2: '#fafdf8', border: '#ccd9c8', ink: '#12301b', sub: '#2c4a35', muted: '#52705a', accent: '#0f6b2f', accentFg: '#ffffff' },
    dark: { ground: '#050906', surface: '#122018', surface2: '#1b2e22', border: '#2a4433', ink: '#c8f5d0', sub: '#9fd8ab', muted: '#6fa67c', accent: '#3fe06f', accentFg: '#06110a' },
  },
  {
    id: 'gruvbox',
    name: 'Gruvbox',
    light: { ground: '#ebdbb2', surface: '#fbf1c7', surface2: '#f9f5d7', border: '#d5c4a1', ink: '#3c3836', sub: '#504945', muted: '#665c54', accent: '#af3a03', accentFg: '#ffffff' },
    dark: { ground: '#282828', surface: '#3c3836', surface2: '#504945', border: '#665c54', ink: '#ebdbb2', sub: '#d5c4a1', muted: '#bdae93', accent: '#fabd2f', accentFg: '#282828' },
  },
  {
    id: 'solarized',
    name: 'Solarized',
    light: { ground: '#eee8d5', surface: '#fdf6e3', surface2: '#fffbf0', border: '#ddd6c1', ink: '#073642', sub: '#2b4c56', muted: '#586e75', accent: '#1f6fa8', accentFg: '#ffffff' }, // accent: blue 268bd2 one step darker
    dark: { ground: '#002b36', surface: '#073642', surface2: '#0b4452', border: '#2a5562', ink: '#eee8d5', sub: '#c9c4b2', muted: '#93a1a1', accent: '#2aa198', accentFg: '#002b36' },
  },
]);

/** The first palette, used when a stored id is unknown. */
export const DEFAULT_PALETTE_ID = PALETTES[0].id;

export const paletteById = (id) => PALETTES.find((p) => p.id === id) ?? null;

/** The palette a background setting paints with, or null when it is not Theme. */
export const paletteOf = (canvasBg) =>
  canvasBg?.type === 'theme' ? (paletteById(canvasBg.palette) ?? PALETTES[0]) : null;

export const hexToRgbList = (hex) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(',');

const mix = (color, pct) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

/**
 * CSS variables for the widgets page, laid over the card style's own profile.
 * Only colors change: radius, shadows and textures stay the card style's.
 *
 * @param {object} palette   from PALETTES
 * @param {boolean} isDark   the resolved mode
 * @param {string} cardStyle 'paper' | 'glass' | 'comic'
 * @returns {Record<string, string>}
 */
export function paletteTokens(palette, isDark, cardStyle) {
  const t = isDark ? palette.dark : palette.light;
  return {
    '--w-ink-1': t.ink,
    '--w-ink-2': t.ink,
    '--w-ink-3': t.sub,
    '--w-ink-4': t.sub,
    '--w-ink-5': t.muted,
    '--w-ink-6': t.muted,
    '--w-surface': t.surface2,
    '--w-surface-2': t.surface2,
    '--w-surface-3': t.border,
    '--w-border': t.border,
    '--w-divider': mix(t.border, 80),
    '--w-page-bg': t.ground,
    // Glass keeps a little of the frosted background behind its cards.
    '--card-bg': cardStyle === 'glass' ? mix(t.surface, 82) : t.surface,
    '--card-border': t.border,
    '--input-border': t.border,
    '--float-bg': t.surface,
    '--panel-bg': t.surface,
    '--modal-bg': t.surface,
    '--w-accent': t.accent,
    '--w-accent-fg': t.accentFg,
    '--w-accent-rgb': hexToRgbList(t.accent),
  };
}

/**
 * Focus Mode's variables for a palette: its dark tone, as Focus Mode is always
 * dark. Spread onto the Focus Mode root after its card and accent variables.
 */
export function focusPaletteVars(palette) {
  const t = palette.dark;
  return {
    '--fm-card-bg': mix(t.surface, 88),
    '--fm-card-border': t.border,
    '--fm-card-texture': 'none',
    '--fm-surface': t.surface2,
    '--fm-surface-2': t.border,
    '--fm-border': t.border,
    '--fm-divider': mix(t.border, 70),
    '--fm-ink-1': t.ink,
    '--fm-ink-2': t.sub,
    '--fm-ink-3': t.muted,
    '--fm-ink-4': mix(t.muted, 70),
    '--fm-popover-bg': t.surface,
    '--fm-popover-border': t.border,
    '--fm-pill-bg': mix(t.surface, 90),
    '--fm-pill-bg-focused': t.surface,
    '--fm-pill-border': t.border,
    '--fm-pill-border-focused': t.muted,
    '--fm-drop-bg': t.surface,
    '--fm-drop-border': t.border,
    '--w-accent': t.accent,
    '--w-accent-fg': t.accentFg,
    '--w-accent-rgb': hexToRgbList(t.accent),
  };
}
