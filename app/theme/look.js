/**
 * The look settings, as every reader has to see them.
 *
 * A look is a widget style with what belongs to it:
 *   paper, glass   take the accent and the background from their own settings
 *   retro          the twelve colors of theme/retro.js, with a highlight of its own
 *   solid          one palette for everything: page, cards, Focus Mode and notes
 *
 * What is stored may be older than this file: a browser that is not updated yet
 * syncs, a parked profile was last used in another version, a backup comes back.
 * So whoever reads stored settings passes them through `cleanLook`, and the old
 * names live nowhere else.
 *
 * Pure: no React, no DOM. The service worker may import it.
 *
 * @since 5.4.0
 */
import { APP_SETTINGS_DEFAULTS } from '../constants/defaults';
import { DEFAULT_PALETTE_ID, paletteById } from './palettes';
import { DEFAULT_HIGHLIGHT, retroColor } from './retro';

const STYLES = new Set(['paper', 'glass', 'retro', 'solid']);
// Up to 5.3 there was Comic. Adapt went in 5.2.
const RENAMED = { comic: 'retro' };

/** A widget style that exists, whatever was stored. */
export const styleOf = (id) => {
  const style = RENAMED[id] ?? id;
  return STYLES.has(style) ? style : APP_SETTINGS_DEFAULTS.cardStyle;
};

const paletteIdOf = (id) => paletteById(id)?.id ?? DEFAULT_PALETTE_ID;

/**
 * Stored settings with their look in today's words. Only what is there is
 * touched: a key that is missing stays missing, for the caller's defaults.
 *
 * @param {Object | null | undefined} state
 */
export function cleanLook(state) {
  if (!state) return state;
  const next = { ...state };
  if ('cardStyle' in state) next.cardStyle = styleOf(state.cardStyle);
  if ('palette' in state) next.palette = paletteIdOf(state.palette);
  if ('retroAccent' in state) next.retroAccent = retroColor(state.retroAccent)?.id ?? DEFAULT_HIGHLIGHT;
  if (state.modePrefs) {
    const tidy = (prefs) => (prefs?.cardStyle ? { ...prefs, cardStyle: styleOf(prefs.cardStyle) } : prefs);
    next.modePrefs = { ...state.modePrefs, light: tidy(state.modePrefs.light), dark: tidy(state.modePrefs.dark) };
  }
  // For a short while a palette was a background. It is the Solid style now, and
  // the photo that was there before it comes back when Solid goes.
  if (state.canvasBg?.type === 'theme') {
    const { palette, ...bg } = state.canvasBg;
    next.canvasBg = { ...bg, type: 'solid' };
    next.palette = paletteIdOf(palette);
    next.cardStyle = 'solid';
  }
  return next;
}

/** The palette a look paints with, or null when its style has none. */
export const paletteFor = (look) =>
  (look?.cardStyle === 'solid' ? (paletteById(look.palette) ?? paletteById(DEFAULT_PALETTE_ID)) : null);
