/**
 * Pure resolver that layers an active profile over the user's base settings.
 *
 * `resolveEffective(baseSettings, profile)` returns the focus-mode settings the
 * app should behave with: focus panels, search bar, tasks, greeting, world
 * clocks, top info items, look-away mode/interval and quiet. It never mutates
 * its inputs and always returns a fresh object.
 *
 * Inherit semantics: a profile field overrides only when it is explicit.
 *   - boolean toggles: `true`/`false` override; `undefined`/absent inherits.
 *   - `focus.bg` / `lookAway.mode === 'inherit'` fall back to the base setting.
 *
 * The settings store does not yet track greeting, world clocks, top info items
 * or quiet (they are static via `ZONES` today), so this resolver supplies their
 * base defaults, matching current behaviour. Store integration lands in P1-06.
 *
 * Keep this module pure: no React, no DOM, no storage, no dayjs.
 *
 * @since 4.9.0
 */

import { APP_SETTINGS_DEFAULTS } from '../constants/defaults';
import { FOCUS_PANEL_KEYS, FOCUS_TOP_KEYS } from './schema';

/** Base defaults for the focus fields the settings store does not track yet. */
const TOP_DEFAULTS = { weatherIcon: true, weatherTemp: true, date: true, year: true, screenTime: true };

/** Resolve a single boolean toggle: explicit profile value wins, else base. */
function resolveBoolean(profileValue, baseValue) {
  return typeof profileValue === 'boolean' ? profileValue : baseValue;
}

/**
 * Resolve the effective focus settings for a base setting set and a profile.
 *
 * A null/undefined profile, or the Default profile (no overrides), resolves to
 * the base settings unchanged. The returned object is always fresh; neither
 * `baseSettings` nor `profile` is mutated.
 *
 * @param {Object} baseSettings Base focus settings (as read from the settings store).
 * @param {import('./schema').ProfileDef|null|undefined} profile Active profile overlay.
 * @returns {Object} Resolved focus settings:
 *   `{ focusPanels, focusSearchBar, focusTasks, focusGreeting, focusWorldClocks,
 *      focusTop, lookAwayEnabled, lookAwayInterval, quiet }`.
 */
export function resolveEffective(baseSettings, profile) {
  const base = baseSettings && typeof baseSettings === 'object' ? baseSettings : {};
  const p = profile && typeof profile === 'object' ? profile : null;

  const focus = p && p.focus && typeof p.focus === 'object' ? p.focus : {};
  const panels = focus.panels && typeof focus.panels === 'object' ? focus.panels : {};
  const top = focus.top && typeof focus.top === 'object' ? focus.top : {};
  const lookAway = p && p.lookAway && typeof p.lookAway === 'object' ? p.lookAway : {};
  const quiet = p ? p.quiet : undefined;

  const basePanels = base.focusPanels ?? APP_SETTINGS_DEFAULTS.focusPanels;
  const baseTop = base.focusTop ?? TOP_DEFAULTS;

  // Panels (left zone): overlay each toggle individually.
  const focusPanels = {};
  for (const key of FOCUS_PANEL_KEYS) {
    focusPanels[key] = resolveBoolean(panels[key], basePanels[key] ?? true);
  }

  // Top info items (weather strip + screen time): overlay each toggle.
  const focusTop = {};
  for (const key of FOCUS_TOP_KEYS) {
    focusTop[key] = resolveBoolean(top[key], baseTop[key] ?? true);
  }

  // Look away: mode drives the on/off switch, interval resolves independently.
  let lookAwayEnabled;
  if (lookAway.mode === 'on') lookAwayEnabled = true;
  else if (lookAway.mode === 'off') lookAwayEnabled = false;
  else lookAwayEnabled = base.lookAwayEnabled ?? APP_SETTINGS_DEFAULTS.lookAwayEnabled;

  const lookAwayInterval =
    typeof lookAway.interval === 'number' && Number.isFinite(lookAway.interval) && lookAway.interval > 0
      ? lookAway.interval
      : base.lookAwayInterval ?? APP_SETTINGS_DEFAULTS.lookAwayInterval;

  return {
    focusPanels,
    focusSearchBar: resolveBoolean(focus.searchBar, base.focusSearchBar ?? APP_SETTINGS_DEFAULTS.focusSearchBar),
    focusTasks: resolveBoolean(focus.tasks, base.focusTasks ?? APP_SETTINGS_DEFAULTS.focusTasks),
    focusGreeting: resolveBoolean(focus.greeting, base.focusGreeting ?? true),
    focusWorldClocks: resolveBoolean(focus.worldClocks, base.focusWorldClocks ?? true),
    focusTop,
    lookAwayEnabled,
    lookAwayInterval,
    quiet: resolveBoolean(quiet, base.quiet ?? false),
  };
}
