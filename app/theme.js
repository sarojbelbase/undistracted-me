import { computeAutoMode } from "./utilities/sunTime";
import { APP_SETTINGS_DEFAULTS } from "./constants/defaults";
export { ACCENT_COLORS } from "./constants/accents";
export { CARD_STYLES } from "./theme/profiles";
import { loadCardStyle } from "./styles/cardStyleLoader";
import { cleanLook, paletteFor, styleOf } from "./theme/look";
import { lookVars } from "./theme/paint";

// What Solid and Retro paint with besides the style itself. Kept here so every
// caller of applyTheme (the store, auto mode, the popup) has it without passing it.
let colors = { palette: undefined, retroAccent: undefined };

/**
 * Set the colors applyTheme paints Solid and Retro with. Call applyTheme after
 * it to repaint.
 * @param {{ palette?: string, retroAccent?: string }} next ids from theme/palettes.js and theme/retro.js
 */
export const setStyleColors = ({ palette, retroAccent }) => {
  colors = { palette, retroAccent };
};

// The variables of the last look, to take off the ones the next does not set. The
// first paint (themeInit.js) is not known here, so it starts with the fullest look.
let painted = Object.keys(lookVars({ cardStyle: "retro" }, false));

/**
 * Apply a look to :root: every CSS variable of it (theme/paint.js) and the data
 * attributes the stylesheets read.
 *
 * @param {string} accent    - accent color name from ACCENT_COLORS
 * @param {string} mode      - 'light' | 'dark' | 'auto'
 * @param {string} cardStyle - 'paper' | 'glass' | 'retro' | 'solid'
 */
export const applyTheme = (accent, mode, cardStyle = APP_SETTINGS_DEFAULTS.cardStyle) => {
  const resolved = mode === "auto" ? computeAutoMode() : mode;
  const root = document.documentElement;
  const look = { accent, cardStyle: styleOf(cardStyle), ...colors };

  const vars = lookVars(look, resolved === "dark");
  painted.forEach((k) => { if (!(k in vars)) root.style.removeProperty(k); });
  painted = Object.keys(vars);
  Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
  root.style.backgroundColor = vars["--w-page-bg"];
  root.dataset.mode = resolved;

  const palette = paletteFor(look);
  if (palette) root.dataset.palette = palette.id;
  else delete root.dataset.palette;

  // data-card-style attribute: enables [data-card-style="…"] CSS selectors
  // in _paper.scss / _glass.scss / _retro.scss for non-token styling
  // (typography weight/letter-spacing, border-radius, scrollbars, etc.).
  root.dataset.cardStyle = look.cardStyle;

  // Load the card-style stylesheet for the styles that have one of their own.
  // `paper` lives in main.scss so the default look has no flash.
  loadCardStyle(look.cardStyle);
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
      const state = cleanLook(stored.state);
      setStyleColors(state);
      return {
        accent: state.accent || APP_SETTINGS_DEFAULTS.accent,
        mode: state.mode || APP_SETTINGS_DEFAULTS.mode,
        cardStyle: state.cardStyle || APP_SETTINGS_DEFAULTS.cardStyle,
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
