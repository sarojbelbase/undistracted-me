/**
 * Pomodoro widget: constants, option arrays and display maps.
 *
 * Never inline these in JSX. Import from here so Settings and Widget
 * stay in sync and option labels are a single source of truth.
 */

// ── Timer presets ────────────────────────────────────────────────────────────
// Defined in ./presets.js (dependency-free, shared with the Notch content script).

export { PRESETS, QUICK_PRESETS, BREAK_OPTIONS, SOURCE, SOURCE_META, SOURCE_ORDER } from './presets';

// ── Timer phases ─────────────────────────────────────────────────────────────

export const PHASE = Object.freeze({
  PICK: 'pick',
  TIMER: 'timer',
  BREAK: 'break',
});

// ── Session types ────────────────────────────────────────────────────────────

export const SESSION_TYPE = Object.freeze({
  FOCUS: 'focus',
  BREAK: 'break',
});

// ── Default per-widget settings (merged with user overrides) ─────────────────
// Defined in constants/defaults.js (WIDGET_SETTINGS_DEFAULTS.pomodoro).
import { WIDGET_SETTINGS_DEFAULTS } from '../../constants/defaults.js';
export const DEFAULT_SETTINGS = WIDGET_SETTINGS_DEFAULTS.pomodoro;

// ── History ──────────────────────────────────────────────────────────────────

export const MAX_HISTORY = 500;

/** A focus session left before this many seconds is a false start, not a stopped session. */
export const MIN_ABANDON_SECS = 30;
export const HISTORY_STORAGE_KEY = 'pomodoro_history';
