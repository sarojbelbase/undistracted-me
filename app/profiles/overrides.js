/**
 * Profile override detection (P2-06).
 *
 * Whether a profile actually carries any override over the base settings.
 * Shared by the Focus Mode overline and any future consumer so "does this
 * profile change anything?" has a single definition.
 *
 * A profile has overrides when it carries any of: widget visibility/layout, a
 * Focus Mode toggle (panels, top info items, search bar, tasks, greeting, world
 * clocks, or a non-inherited background), a look-away change, quiet mode, or
 * site blocking. The built-in Default profile has none of these, so it reports
 * false.
 *
 * Keep this module pure: no React, no DOM, no storage, no dayjs.
 *
 * @since 4.10.0
 */

import { hasWidgetOverrides } from './layoutOverlay';
import { FOCUS_PANEL_KEYS, FOCUS_TOP_KEYS } from './schema';

/** True when any Focus Mode override is present (panels/top/toggles/bg). */
function hasFocusOverride(focus) {
  if (!focus || typeof focus !== 'object') return false;

  const panels = focus.panels && typeof focus.panels === 'object' ? focus.panels : {};
  for (const key of FOCUS_PANEL_KEYS) {
    if (typeof panels[key] === 'boolean') return true;
  }

  const top = focus.top && typeof focus.top === 'object' ? focus.top : {};
  for (const key of FOCUS_TOP_KEYS) {
    if (typeof top[key] === 'boolean') return true;
  }

  for (const key of ['searchBar', 'tasks', 'greeting', 'worldClocks']) {
    if (typeof focus[key] === 'boolean') return true;
  }

  const bg = focus.bg;
  return !!(bg && typeof bg === 'object' && bg.inherit === false);
}

/** True when a look-away override is present (non-inherit mode, or a finite interval). */
function hasLookAwayOverride(lookAway) {
  if (!lookAway || typeof lookAway !== 'object') return false;
  if (lookAway.mode !== undefined && lookAway.mode !== 'inherit') return true;
  return (
    typeof lookAway.interval === 'number' &&
    Number.isFinite(lookAway.interval) &&
    lookAway.interval > 0
  );
}

/** True when a site-blocking override is present (any site, or a non-default mode). */
function hasBlockingOverride(blocking) {
  if (!blocking || typeof blocking !== 'object') return false;
  if (Array.isArray(blocking.sites) && blocking.sites.length > 0) return true;
  return blocking.mode !== undefined && blocking.mode !== 'while-active';
}

/**
 * Whether `profile` carries any override over the base settings.
 *
 * @param {import('./schema').ProfileDef|null|undefined} profile Active profile.
 * @returns {boolean} True when the profile changes anything; false for the
 *   Default profile (and any empty or malformed input).
 */
export function hasProfileOverrides(profile) {
  if (!profile || typeof profile !== 'object') return false;
  if (hasWidgetOverrides(profile.widgets)) return true;
  if (hasFocusOverride(profile.focus)) return true;
  if (hasLookAwayOverride(profile.lookAway)) return true;
  if (typeof profile.quiet === 'boolean') return true;
  return hasBlockingOverride(profile.blocking);
}
