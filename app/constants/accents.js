/**
 * Single source of truth for all accent color definitions.
 *
 * Each accent has two tone pairs:
 *   hex / fg      : light-mode: dark saturated hue on white surface (≥4.5:1 WCAG AA)
 *   darkHex / darkFg: dark-mode: luminous tonal variant on near-black surface (≥4.5:1 AA)
 *
 * fg is #ffffff (pure white): maximizes contrast on all dark light-mode hex values.
 * darkFg is #000000 (pure black): maximizes contrast on all luminous dark-mode hex values.
 * Both are strictly better than the prior #f3f3f3 / #111111 "near" versions:
 *   light fg #f3f3f3 → #ffffff: +0.4–0.7 ratio points on every accent
 *   dark fg  #111111 → #000000: +0.8–1.4 ratio points on every accent
 * Light text (#ffffff) on dark-mode accents and dark text (#000000) on light-mode accents
 * always fail (1.x–3.x:1): no "cross direction" is possible here.
 *
 * Dark-mode accents are ~60–70 % lightness (HSL) so they glow against #1c1c1c flat
 * and rgba(255,255,255,0.10) glass surfaces without going neon.
 *
 * Imported by both theme.js (full React runtime) and themeInit.js (pre-paint flash prevention).
 */
export const ACCENT_COLORS = [
  // name            light hex   light fg   dark hex    dark fg
  // Ordered by colour spectrum (neutral → red → orange → yellow → green →
  // cyan → blue → indigo → purple → brown) so adjacent swatches are visually
  // related. Matte Black (neutral) leads; Cocoa (earth tone) closes the row.
  { name: 'Matte Black', hex: '#111111', fg: '#ffffff', darkHex: '#d4d4d4', darkFg: '#000000' }, // light 18.9:1 AAA | dark 14.2:1 AAA
  { name: 'Strawberry',  hex: '#C6262E', fg: '#ffffff', darkHex: '#FF6B78', darkFg: '#000000' }, // light  5.6:1 AA  | dark  7.6:1 AAA
  { name: 'Rose',        hex: '#B02E5C', fg: '#ffffff', darkHex: '#FF7BA5', darkFg: '#000000' }, // light  6.2:1 AA  | dark  7.0:1 AAA
  { name: 'Orange',      hex: '#B54E00', fg: '#ffffff', darkHex: '#FF9147', darkFg: '#000000' }, // light  5.2:1 AA  | dark  9.4:1 AAA
  { name: 'Banana',      hex: '#8B6500', fg: '#ffffff', darkHex: '#FFC83A', darkFg: '#000000' }, // light  5.3:1 AA  | dark 13.6:1 AAA
  { name: 'Lime',        hex: '#3E7A0A', fg: '#ffffff', darkHex: '#7EDE38', darkFg: '#000000' }, // light  5.3:1 AA  | dark 12.4:1 AAA
  { name: 'Emerald',     hex: '#0B7A45', fg: '#ffffff', darkHex: '#3DDC84', darkFg: '#000000' }, // light  5.4:1 AA  | dark  9.6:1 AAA
  { name: 'Mint',        hex: '#157A6A', fg: '#ffffff', darkHex: '#3DCFB8', darkFg: '#000000' }, // light  5.2:1 AA  | dark 10.8:1 AAA
  { name: 'Cyan',        hex: '#0E7490', fg: '#ffffff', darkHex: '#4AD5F0', darkFg: '#000000' }, // light  5.4:1 AA  | dark  9.8:1 AAA
  { name: 'Blueberry',   hex: '#1868CF', fg: '#ffffff', darkHex: '#5AAEFF', darkFg: '#000000' }, // light  5.4:1 AA  | dark  8.9:1 AAA
  { name: 'Indigo',      hex: '#3B4CCA', fg: '#ffffff', darkHex: '#8A96FF', darkFg: '#000000' }, // light  6.8:1 AA  | dark  6.4:1 AAA
  { name: 'Grape',       hex: '#7E32B8', fg: '#ffffff', darkHex: '#C08BFF', darkFg: '#000000' }, // light  6.9:1 AA  | dark  8.4:1 AAA
  { name: 'Cocoa',       hex: '#715344', fg: '#ffffff', darkHex: '#D4907F', darkFg: '#000000' }, // light  6.9:1 AA  | dark  8.1:1 AAA
];

// ─── Focus Mode accent CSS var helpers ───────────────────────────────────────
// Focus Mode always renders over a dark backdrop (photo/orb), so it always
// needs the dark-tone accent regardless of canvas mode setting.

function _hexToRgb(hex) {
  const h = hex.replace('#', '');
  return `${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}`;
}

/**
 * Returns CSS var overrides that pin --w-accent / --w-accent-fg / --w-accent-rgb
 * to the dark-tone variant of the named accent.
 * Spread this onto any element that always renders over a dark surface (FM root
 * div, portalled FM dialogs).
 */
export function getFMAccentVars(accentName) {
  const a = ACCENT_COLORS.find(c => c.name === accentName) || ACCENT_COLORS[0];
  const hex = a.darkHex ?? a.hex;
  const fg  = a.darkFg  ?? a.fg;
  return {
    '--w-accent':     hex,
    '--w-accent-fg':  fg,
    '--w-accent-rgb': _hexToRgb(hex),
  };
}

/**
 * Resolve a named accent to the hex tone for the current canvas mode.
 *
 * Light mode uses `hex`; dark mode uses the luminous `darkHex` variant (so the
 * dot reads against the dark surface), falling back to `hex` when a dark tone
 * is absent. This is the same per-mode resolution `theme.js` `applyTheme` and
 * the profile-colour dot in `app/components/settings/Profiles.jsx` use, promoted
 * to a shared helper for P2-01/P2-02.
 *
 * @param {string} name   Accent name from `ACCENT_COLORS`.
 * @param {boolean} isDark True when the effective canvas mode is dark.
 * @returns {string} Resolved hex colour (with leading `#`).
 * @since 4.10.0
 */
export function resolveAccentHex(name, isDark) {
  const color = ACCENT_COLORS.find((c) => c.name === name) || ACCENT_COLORS[0];
  return isDark ? (color.darkHex ?? color.hex) : color.hex;
}

/**
 * Foreground colour that reads on top of the accent, per mode. Dark mode uses
 * `darkFg` where present, falling back to `fg`. The notch theme mirror is the
 * consumer today.
 *
 * @param {string} name Accent name from `ACCENT_COLORS`.
 * @param {boolean} isDark True when the effective canvas mode is dark.
 * @returns {string} Resolved hex colour (with leading `#`).
 */
export function resolveAccentFg(name, isDark) {
  const color = ACCENT_COLORS.find((c) => c.name === name) || ACCENT_COLORS[0];
  return isDark ? (color.darkFg ?? color.fg) : color.fg;
}
