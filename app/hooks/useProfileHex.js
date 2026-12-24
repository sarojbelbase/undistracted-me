/**
 * Theme helpers for anything that paints a profile colour.
 *
 * Why this exists: ProfileChip, ProfileSwitcher and the toolbar ProfileSection
 * each re-implemented the same four lines (read mode / accent / cardStyle, run
 * useAutoTheme with `apply: false`, compare to "dark", resolve the accent hex).
 * One hook, one place to fix it.
 *
 * Focus Mode is always dark, so pass `fm` to pin the dark tone there.
 *
 * Drop-in for: app/components/ui/ProfileChip.jsx (deleted by the ModeDock task),
 * app/components/ProfileSwitcher/ProfileSwitcher.jsx,
 * app/components/Popup/ProfileSection.jsx.
 */
import { useSettingsStore } from '../store';
import { useAutoTheme } from './useAutoTheme';
import { resolveAccentHex } from '../constants/accents';
import { mono } from '../theme/mono';

/** True when the effective canvas mode is dark (or `fm` pins it). */
export function useIsDarkCanvas(fm = false) {
  const mode = useSettingsStore((s) => s.mode);
  const accent = useSettingsStore((s) => s.accent);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const effectiveMode = useAutoTheme(mode, accent, cardStyle, { apply: false });
  return fm || effectiveMode === 'dark';
}

/** A profile's color for the current mode. In the Retro style it is the ink of the page. */
export function useProfileHex(colorName, { fm = false } = {}) {
  const isDark = useIsDarkCanvas(fm);
  return mono(resolveAccentHex(colorName, isDark));
}
