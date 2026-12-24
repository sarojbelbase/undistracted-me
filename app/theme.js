import { computeAutoMode } from "./utilities/sunTime";
import { THEME_PROFILES } from "./theme/profiles";
import { APP_SETTINGS_DEFAULTS } from "./constants/defaults";
export { ACCENT_COLORS } from "./constants/accents";
export { CARD_STYLES } from "./theme/profiles";
import { ACCENT_COLORS } from "./constants/accents";
import { loadCardStyle } from "./styles/cardStyleLoader";
import { PALETTES, paletteById, paletteOf, paletteTokens } from "./theme/palettes";
import { shadeFor } from "./theme/shade";

// Every variable a palette sets, to take back off when the palette goes.
const PALETTE_KEYS = Object.keys(paletteTokens(PALETTES[0], false, "paper"));

// The Theme background's palette, or null. Kept here so every caller of
// applyTheme (the store, auto mode, the popup) paints with it without passing it.
let activePalette = null;

/**
 * Set the palette applyTheme paints with: an id from theme/palettes.js, or null
 * for none. Call applyTheme after it to repaint.
 */
export const setThemePalette = (id) => {
  activePalette = id ? paletteById(id) : null;
};

const hexToRgb = (hex) => {
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  return `${r},${g},${b}`;
};

/**
 * Apply theme + card-style CSS custom properties to :root.
 *
 * Reads the complete per-theme profile from THEME_PROFILES (app/theme/profiles.js)
 *: the single source of truth for every styling dimension. Each profile's
 * light/dark map already includes the base ink/surface scale, semantic colors,
 * and card/panel/modal surface tokens, so applying it wholesale swaps the whole
 * look at once.
 *
 * @param {string} accent    - accent color name from ACCENT_COLORS
 * @param {string} mode      - 'light' | 'dark' | 'auto'
 * @param {string} cardStyle - 'paper' | 'glass' | 'comic'
 */
export const applyTheme = (accent, mode, cardStyle = APP_SETTINGS_DEFAULTS.cardStyle) => {
  const resolved = mode === "auto" ? computeAutoMode() : mode;
  const root = document.documentElement;

  // Complete theme profile (base ink/surface + semantic + card/panel/modal).
  const profile = THEME_PROFILES[cardStyle] ?? THEME_PROFILES[APP_SETTINGS_DEFAULTS.cardStyle];
  const tokens = profile[resolved] ?? profile.light;
  Object.entries(tokens).forEach(([k, v]) => root.style.setProperty(k, v));
  // A Theme palette repaints the colors over the card style's profile.
  const palette = activePalette ? paletteTokens(activePalette, resolved === "dark", cardStyle) : null;
  if (palette) Object.entries(palette).forEach(([k, v]) => root.style.setProperty(k, v));
  else PALETTE_KEYS.forEach((k) => { if (!(k in tokens)) root.style.removeProperty(k); });
  if (activePalette) root.dataset.palette = activePalette.id;
  else delete root.dataset.palette;
  // The html background follows the page ground, so leaving a palette takes its color back off.
  root.style.backgroundColor = (palette ?? tokens)["--w-page-bg"];

  // Accent colour: pick the luminous dark-mode tonal variant when in dark mode.
  // Null-safe: if the accent list is empty / the name doesn't resolve, fall back
  // to neutral monochrome tones (matching the "Matte Black" pair) so this never throws.
  const color =
    ACCENT_COLORS.find((a) => a.name === accent) || ACCENT_COLORS[0];
  const isDark = resolved === "dark";
  const accentHex = isDark
    ? (color?.darkHex ?? color?.hex ?? "#d4d4d4")
    : (color?.hex ?? "#111111");
  const accentFg = isDark
    ? (color?.darkFg ?? color?.fg ?? "#000000")
    : (color?.fg ?? "#ffffff");
  // The palette brings its own accent.
  if (!palette) {
    root.style.setProperty("--w-accent", accentHex);
    root.style.setProperty("--w-accent-fg", accentFg);
    root.style.setProperty("--w-accent-rgb", hexToRgb(accentHex));
  }
  root.style.setProperty("--w-accent-shade", shadeFor(palette?.["--w-accent"] ?? accentHex));
  root.dataset.mode = resolved;

  // data-card-style attribute: enables [data-card-style="…"] CSS selectors
  // in _paper.scss / _glass.scss / _comic.scss for non-token styling
  // (typography weight/letter-spacing, border-radius, scrollbars, etc.).
  root.dataset.cardStyle = cardStyle ?? APP_SETTINGS_DEFAULTS.cardStyle;

  // Load the card-style stylesheet for non-default styles (comic / glass).
  // `paper` lives in main.scss so the default look has no flash.
  loadCardStyle(cardStyle);
};

/**
 * Apply theme immediately on module load to prevent flash of unstyled content.
 * Reads from the Zustand persist key first, falling back to legacy per-key
 * entries so existing users are not affected after the Zustand migration.
 */
const _getInitTheme = () => {
  try {
    const stored = JSON.parse(localStorage.getItem("undistracted_settings"));
    if (stored?.state) {
      setThemePalette(paletteOf(stored.state.canvasBg)?.id ?? null);
      return {
        accent: stored.state.accent || APP_SETTINGS_DEFAULTS.accent,
        mode: stored.state.mode || APP_SETTINGS_DEFAULTS.mode,
        cardStyle: stored.state.cardStyle || APP_SETTINGS_DEFAULTS.cardStyle,
      };
    }
  } catch {
    /* ignore */
  }
  // Fall back to legacy per-key entries. Defaults are owned by
  // APP_SETTINGS_DEFAULTS so first installs always boot with the intended
  // theme/accent/card style (no OS color-scheme override).
  const storedMode = localStorage.getItem("app_mode");
  return {
    accent: localStorage.getItem("app_accent") || APP_SETTINGS_DEFAULTS.accent,
    mode: storedMode || APP_SETTINGS_DEFAULTS.mode,
    cardStyle: APP_SETTINGS_DEFAULTS.cardStyle,
  };
};

const {
  accent: _initAccent,
  mode: _initMode,
  cardStyle: _initCardStyle,
} = _getInitTheme();
applyTheme(_initAccent, _initMode, _initCardStyle);
