/**
 * Profile presets and the built-in Default profile (pure factories).
 *
 * Every factory returns a fresh `ProfileDef`. Presets are intentionally sparse:
 * they set only the overrides listed in `.docs/DESIGN-PROFILES.md` section 2.2
 * and leave every other leaf `undefined` so the resolver inherits the base
 * setting. The Default profile has no overrides at all, equal to today's setup.
 *
 * Keep this module pure: no React, no DOM, no storage, no dayjs. Real edit
 * timestamps are stamped by the store (P1-02), so factory data uses `updatedAt:
 * 0` and stays deterministic.
 *
 * @since 4.9.0
 */

import { normalizeProfile } from './schema';

/** Stable id of the built-in Default profile. */
export const DEFAULT_PROFILE_ID = 'default';

/**
 * Profiles feature flag, default on. There is no remote config: the only off
 * switch is shipping an update (`.docs/DESIGN-PROFILES.md` section 1).
 */
export const PROFILES_ENABLED_DEFAULT = true;

/** Stable preset ids, in display order. */
export const PRESET_IDS = ['work', 'study', 'personal', 'research', 'quiet'];

/** Sites the Work and Study presets block while active. */
const FOCUS_BLOCKED_SITES = ['youtube.com', 'reddit.com', 'x.com', 'facebook.com'];

/** Freeze an object graph so a shared constant can never be mutated by a caller. */
function deepFreeze(obj) {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const value of Object.values(obj)) deepFreeze(value);
  }
  return obj;
}

/** Shared structural fields for presets: no-op defaults, only deltas differ. */
function presetShell(id, name, color, icon, order) {
  return {
    id,
    name,
    color,
    icon,
    order,
    isDefault: false,
    tintCanvas: false,
    blocking: { sites: [], mode: 'while-active' },
    widgets: { visible: 'all', layouts: {} },
    focus: {
      panels: {},
      searchBar: undefined,
      tasks: undefined,
      greeting: undefined,
      worldClocks: undefined,
      top: {},
      bg: { inherit: true },
    },
    lookAway: { mode: 'inherit' },
    quiet: undefined,
    schedule: { enabled: false, days: [], start: null, end: null },
    strict: { enabled: false },
    allowAiSwitch: true,
    updatedAt: 0,
  };
}

// ─── Presets ──────────────────────────────────────────────────────────────────

/** Work: blocks social + YouTube + Reddit, enables pomodoro and tasks, hides greeting. */
function createWorkProfile() {
  return normalizeProfile({
    ...presetShell('preset_work', 'Work', 'Cocoa', 'briefcase', 1),
    blocking: { sites: [...FOCUS_BLOCKED_SITES], mode: 'while-active' },
    focus: {
      panels: { pomodoro: true },
      tasks: true,
      greeting: false,
    },
  });
}

/** Study: blocks social + YouTube + Reddit, keeps search bar and tasks, hides stock and spotify. */
function createStudyProfile() {
  return normalizeProfile({
    ...presetShell('preset_study', 'Study', 'Blueberry', 'book', 2),
    blocking: { sites: [...FOCUS_BLOCKED_SITES], mode: 'while-active' },
    focus: {
      panels: { stock: false, spotify: false },
      searchBar: true,
      tasks: true,
    },
  });
}

/** Personal: no blocks, all panels on, greeting on. */
function createPersonalProfile() {
  return normalizeProfile({
    ...presetShell('preset_personal', 'Personal', 'Rose', 'person', 3),
    focus: {
      panels: { pomodoro: true, event: true, occasion: true, stock: true, spotify: true },
      greeting: true,
    },
  });
}

/** Research: no blocks, hides occasion/stock/spotify panels and world clocks. */
function createResearchProfile() {
  return normalizeProfile({
    ...presetShell('preset_research', 'Research', 'Emerald', 'search', 4),
    focus: {
      panels: { occasion: false, stock: false, spotify: false },
      worldClocks: false,
    },
  });
}

/** Quiet: quiet mode on, only clock and date visible, all panels off, look away on. */
function createQuietProfile() {
  return normalizeProfile({
    ...presetShell('preset_quiet', 'Quiet', 'Indigo', 'moon', 5),
    focus: {
      panels: { pomodoro: false, event: false, occasion: false, stock: false, spotify: false },
      searchBar: false,
      tasks: false,
      greeting: false,
      worldClocks: false,
      top: { weatherIcon: false, weatherTemp: false, date: true, year: false, screenTime: false },
    },
    lookAway: { mode: 'on', interval: 20 },
    quiet: true,
  });
}

const PRESET_FACTORIES = {
  work: createWorkProfile,
  study: createStudyProfile,
  personal: createPersonalProfile,
  research: createResearchProfile,
  quiet: createQuietProfile,
};

// ─── Default profile ──────────────────────────────────────────────────────────

/** Default: equal to today's setup, no overrides, `isDefault` true. */
export function createDefaultProfile() {
  return normalizeProfile({
    id: DEFAULT_PROFILE_ID,
    name: 'Default',
    color: 'Cocoa',
    icon: 'person',
    order: 0,
    isDefault: true,
    tintCanvas: false,
    blocking: { sites: [], mode: 'while-active' },
    widgets: { visible: 'all', layouts: {} },
    focus: {
      panels: {},
      top: {},
      bg: { inherit: true },
    },
    lookAway: { mode: 'inherit' },
    quiet: undefined,
    schedule: { enabled: false, days: [], start: null, end: null },
    strict: { enabled: false },
    allowAiSwitch: true,
    updatedAt: 0,
  });
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Build a fresh preset profile by id key (`work`, `study`, `personal`,
 * `research`, `quiet`). Returns `null` for an unknown key.
 *
 * @param {string} key Preset id key.
 * @returns {import('./schema').ProfileDef|null} A fresh normalized profile.
 */
export function createPresetProfile(key) {
  const factory = PRESET_FACTORIES[key];
  return factory ? factory() : null;
}

/** Read-only lookup of every preset (frozen), keyed by preset id. */
export const PRESETS = deepFreeze(
  Object.fromEntries(PRESET_IDS.map((key) => [key, createPresetProfile(key)]))
);

/** Read-only built-in Default profile (frozen). Use `createDefaultProfile` for an editable copy. */
export const DEFAULT_PROFILE = deepFreeze(createDefaultProfile());
