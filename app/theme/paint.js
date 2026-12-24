/**
 * Every CSS variable of a look, in one object: the profile of its widget style,
 * the palette or the highlight that goes with it, and the accent.
 *
 * `lookVars` is for the page. Both that paint use it, the first paint
 * (themeInit.js) and applyTheme (theme.js), so the page cannot change color
 * between the two. MiniTab draws a small picture of another profile with it.
 * `focusVars` is for Focus Mode, which is always dark, and for its dialogs.
 *
 * Pure: no React, no DOM.
 *
 * @since 5.4.0
 */
import { ACCENT_COLORS, getFMAccentVars } from '../constants/accents';
import { paletteFor, styleOf } from './look';
import { focusPaletteVars, hexToRgbList, paletteTokens } from './palettes';
import { THEME_PROFILES } from './profiles';
import { highlightVars, monoVars } from './retro';
import { shadeFor } from './shade';

const accentVars = (hex, fg) => ({
  '--w-accent': hex,
  '--w-accent-fg': fg,
  '--w-accent-rgb': hexToRgbList(hex),
  '--w-accent-shade': shadeFor(hex),
});

/** The accent of the settings. An unknown name gives the first one. */
const ownAccent = (name, isDark) => {
  const color = ACCENT_COLORS.find((a) => a.name === name) ?? ACCENT_COLORS[0];
  return isDark
    ? accentVars(color?.darkHex ?? color?.hex ?? '#d4d4d4', color?.darkFg ?? color?.fg ?? '#000000')
    : accentVars(color?.hex ?? '#111111', color?.fg ?? '#ffffff');
};

/**
 * @param {{ accent?: string, cardStyle?: string, palette?: string, retroAccent?: string }} look
 * @param {boolean} isDark the resolved mode
 * @returns {Record<string, string>}
 */
export function lookVars(look, isDark) {
  const style = styleOf(look.cardStyle);
  const mode = isDark ? 'dark' : 'light';
  const base = THEME_PROFILES[style][mode];
  if (style === 'solid') {
    const palette = paletteFor({ ...look, cardStyle: style });
    const { accent, accentFg } = palette[mode];
    return { ...base, ...paletteTokens(palette, isDark), ...accentVars(accent, accentFg) };
  }
  if (style === 'retro') {
    // Black or white like the text. What is picked or on has the highlight.
    return {
      ...base,
      ...accentVars(base['--w-ink-1'], base['--card-bg']),
      ...monoVars(base['--w-ink-1'], base['--card-bg'], base['--w-surface-2']),
      ...highlightVars(look.retroAccent),
    };
  }
  return { ...base, ...ownAccent(look.accent, isDark) };
}

/**
 * @param {{ accent?: string, cardStyle?: string, palette?: string, retroAccent?: string }} look
 * @returns {Record<string, string>}
 */
export function focusVars(look) {
  const style = styleOf(look.cardStyle);
  const base = THEME_PROFILES[style].focus;
  if (style === 'solid') return { ...base, ...focusPaletteVars(paletteFor({ ...look, cardStyle: style })) };
  if (style === 'retro') {
    return {
      ...base,
      ...accentVars(base['--fm-ink-1'], base['--fm-card-bg']),
      ...monoVars(base['--fm-ink-1'], base['--fm-card-bg'], base['--fm-surface']),
      ...highlightVars(look.retroAccent),
    };
  }
  return { ...base, ...getFMAccentVars(look.accent) };
}
