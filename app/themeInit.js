/**
 * Theme initialisation: runs as the very first module import in index.jsx.
 * Sets data-mode and CSS variables on <html> from localStorage before React
 * renders, preventing a light-flash on dark-mode page loads.
 *
 * 'auto' mode is resolved synchronously here using cached coordinates
 * (or Kathmandu fallback) so there is no flash when the page loads at night.
 */

import { computeAutoMode } from './utilities/sunTime';
import { APP_SETTINGS_DEFAULTS } from './constants/defaults';
import { loadCardStyle } from './styles/cardStyleLoader';
import { cleanLook, paletteFor } from './theme/look';
import { lookVars } from './theme/paint';

try {
  // Prefer the Zustand persist key: this is where settings live after first run.
  // Fall back to legacy per-key entries for first-time users migrating from older builds.
  const stored = JSON.parse(localStorage.getItem('undistracted_settings') || 'null');
  const state = cleanLook(stored?.state) ?? {
    mode: localStorage.getItem('app_mode'),
    accent: localStorage.getItem('app_accent'),
  };
  const look = {
    accent: state.accent || APP_SETTINGS_DEFAULTS.accent,
    cardStyle: state.cardStyle || APP_SETTINGS_DEFAULTS.cardStyle,
    palette: state.palette,
    retroAccent: state.retroAccent,
  };
  const chosen = state.mode || APP_SETTINGS_DEFAULTS.mode;
  // Resolve 'auto' synchronously before painting: uses cached coords or Kathmandu
  const mode = chosen === 'auto' ? computeAutoMode() : chosen;

  // The same variables as applyTheme sets a moment later, so nothing flashes.
  const root = document.documentElement;
  const vars = lookVars(look, mode === 'dark');
  Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
  root.style.backgroundColor = vars['--w-page-bg'];

  root.dataset.mode = mode;
  root.dataset.cardStyle = look.cardStyle;
  const palette = paletteFor(look);
  if (palette) root.dataset.palette = palette.id;
  // Load the card-style stylesheet for the styles that have one of their own.
  // `paper` lives in main.scss so the default look has no flash.
  loadCardStyle(look.cardStyle);
} catch (_) { /* localStorage unavailable */ }
