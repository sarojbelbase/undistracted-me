/**
 * Resolved focus settings hook.
 *
 * Layers the active profile's focus/look-away/quiet overlay over the user's
 * base settings, using `resolveEffective` from `app/profiles/resolve.js`. The
 * result is memoized so the returned object identity is stable across renders
 * while neither the base settings nor the active profile change.
 *
 * Focus zones, panels, the search bar, tasks, greeting, world clocks and top
 * info items read their values from this hook instead of the raw settings store
 * (P1-06). Everything else (clockFormat, dateFormat, accent, cardStyle,
 * background, ...) keeps reading base settings directly.
 *
 * @since 4.9.0
 */

import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useSettingsStore } from '../store';
import { useActiveProfile } from '../profiles/activeProfile';
import { resolveEffective } from '../profiles/resolve';

/**
 * The resolved focus settings for the current base settings + active profile.
 *
 * @returns {Object} `resolveEffective` output:
 *   `{ focusPanels, focusSearchBar, focusTasks, focusGreeting, focusWorldClocks,
 *      focusTop, lookAwayEnabled, lookAwayInterval, quiet }`.
 */
export function useResolvedFocus() {
  const baseSettings = useSettingsStore(
    useShallow((s) => ({
      focusPanels: s.focusPanels,
      focusSearchBar: s.focusSearchBar,
      focusTasks: s.focusTasks,
      focusGreeting: s.focusGreeting,
      focusWorldClocks: s.focusWorldClocks,
      focusTop: s.focusTop,
      lookAwayEnabled: s.lookAwayEnabled,
      lookAwayInterval: s.lookAwayInterval,
      quiet: s.quiet,
    })),
  );
  const profile = useActiveProfile();

  return useMemo(() => resolveEffective(baseSettings, profile), [baseSettings, profile]);
}
