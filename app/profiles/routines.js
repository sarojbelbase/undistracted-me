/**
 * Routines: pure data model and trigger evaluation for the Routines feature
 * (Profile Studio Phase 1, modeled on Samsung Modes-and-Routines and Apple
 * Shortcuts).
 *
 * A routine is an "if this, then that" rule scoped to a profile:
 *   - a `trigger` (`manual`, `schedule` time-of-day + days, `profile`
 *     activation, `location` city match, `battery` level threshold, or `app`
 *     site match), and
 *   - a list of `actions` that change device state (switch profile, show/hide
 *     widgets, apply a layout, change theme, notify, toggle a Focus setting),
 *     fetch/embed content (`fetchJson`, `embedUrl`) or open tabs
 *     (`openTab`, `openTabGroup`).
 *
 * Routines are stored as `ProfileDef.routines` (see `schema.js`), so this
 * module keeps the same "pure" discipline: no React, no DOM, no storage.
 * `formatNextRun` is the one exception and uses dayjs purely for date
 * formatting. Normalization never invents overrides: an invalid entry is
 * dropped, never repaired into something the user did not author.
 *
 * @since 4.12.0
 */

import dayjs from 'dayjs';
import { ACCENT_COLORS } from '../constants/accents';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Valid routine trigger types, in display order. */
export const ROUTINE_TRIGGER_TYPES = ['manual', 'schedule', 'profile', 'location', 'battery', 'app'];

/** Valid routine action types. */
export const ROUTINE_ACTION_TYPES = [
  'activateProfile',
  'setWidgetVisibility',
  'applyLayout',
  'setTheme',
  'notify',
  'toggleFocusSetting',
  'fetchJson',
  'embedUrl',
  'openTab',
  'openTabGroup',
  'runFlow',
];

/**
 * Focus settings a `toggleFocusSetting` action may target. `searchBar` and
 * `tasks` map to the base Focus Mode toggles; the rest are left-zone panel keys
 * (the same keys `FOCUS_PANEL_KEYS` exposes).
 */
export const ROUTINE_FOCUS_KEYS = [
  'searchBar',
  'tasks',
  'pomodoro',
  'event',
  'occasion',
  'stock',
  'spotify',
];

/** Accent colour names a routine may use (mirrors `ACCENT_COLORS` order). */
const ROUTINE_COLORS = ACCENT_COLORS.map((c) => c.name);

/**
 * Action types the service worker can fire on a `schedule` or `app` trigger.
 * `openTab`/`openTabGroup` are included so a routine can open sites with the
 * new-tab page closed; `runFlow` starts a recorded flow in the service worker. Every other action stays page-only (handled by
 * `routinesRuntime.js`).
 */
export const SW_ROUTINE_ACTION_TYPES = ['notify', 'activateProfile', 'openTab', 'openTabGroup', 'runFlow'];

/**
 * Whether a routine's action can run with the new-tab page closed.
 * `manual` runs in the page the user is already looking at; `schedule` and
 * `app` fire from the service worker but only for SW-capable actions; the
 * rest (`profile`, `location`, `battery`) are evaluated in the page.
 */
export function runsWithoutNewTab(trigger, action) {
  if (trigger.type === 'manual') return true; // user is in the page
  if (trigger.type === 'schedule' || trigger.type === 'app') return SW_ROUTINE_ACTION_TYPES.includes(action.type);
  return false; // profile, location and battery are evaluated in the page
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** True for a valid `HH:MM` time (hours 0-23). */
function isValidTime(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(value);
  if (!match) return false;
  return Number(match[1]) <= 23;
}

/** Coerce an arbitrary value into a valid action, or `null` when invalid. */
function normalizeAction(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  if (!ROUTINE_ACTION_TYPES.includes(input.type)) return null;
  const params =
    input.params && typeof input.params === 'object' && !Array.isArray(input.params)
      ? { ...input.params }
      : {};
  return { type: input.type, params };
}

/**
 * Coerce an arbitrary value into a valid trigger. Every field is always present
 * so callers can read it without a null check; an invalid value collapses to a
 * neutral default rather than being repaired:
 *   - `schedule`: `time` (`HH:MM` or null) and `days` (0-6).
 *   - `location`: `city` (trimmed string, '' when absent).
 *   - `battery`: `level` (integer 0-100, or null when absent) and `charging`
 *     (boolean, or `undefined` when unset).
 *   - `app`: `url` (trimmed string, '' when absent).
 */
function normalizeTrigger(input) {
  const source = input && typeof input === 'object' ? input : {};
  const type = ROUTINE_TRIGGER_TYPES.includes(source.type) ? source.type : 'manual';
  const days = Array.isArray(source.days)
    ? source.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    : [];
  const time = isValidTime(source.time) ? source.time : null;
  const city = typeof source.city === 'string' ? source.city.trim() : '';
  const level =
    Number.isInteger(source.level) && source.level >= 0 && source.level <= 100
      ? source.level
      : null;
  const charging = typeof source.charging === 'boolean' ? source.charging : undefined;
  const url = typeof source.url === 'string' ? source.url.trim() : '';
  return { type, time, days, city, level, charging, url };
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Normalize a raw routine into a fresh, valid routine object, or `null` when
 * the input is not a plain object or lacks a non-empty string `id`. Every
 * returned object, array and nested `trigger`/`actions` is newly allocated, so
 * the result never shares references with the input.
 *
 * @param {unknown} input Raw routine data.
 * @returns {Object|null} A fresh normalized routine, or `null` if invalid.
 */
export function normalizeRoutine(input) {
  if (input == null || typeof input !== 'object' || Array.isArray(input)) return null;
  const id = typeof input.id === 'string' && input.id.trim() ? input.id.trim() : null;
  if (!id) return null;

  return {
    id,
    name: typeof input.name === 'string' && input.name.trim() ? input.name.trim() : 'Routine',
    enabled: input.enabled !== false,
    icon: typeof input.icon === 'string' && input.icon.trim() ? input.icon.trim() : 'star',
    color: ROUTINE_COLORS.includes(input.color) ? input.color : 'Cocoa',
    trigger: normalizeTrigger(input.trigger),
    actions: (Array.isArray(input.actions) ? input.actions : [])
      .map(normalizeAction)
      .filter(Boolean),
  };
}

/**
 * Normalize a raw routines list into a fresh array of valid routines, dropping
 * invalid entries and duplicate ids (first wins). Returns `[]` for non-array
 * input.
 *
 * @param {unknown} list Raw routines list.
 * @returns {Object[]} A fresh array of normalized routines.
 */
export function normalizeRoutines(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const entry of list) {
    const routine = normalizeRoutine(entry);
    if (routine && !out.some((r) => r.id === routine.id)) out.push(routine);
  }
  return out;
}

/**
 * Reduce a profile's routines to the minimal slice the service worker can
 * evaluate: enabled `schedule`- or `app`-triggered routines whose actions are
 * only the SW-firable types (`notify`, `activateProfile`, `openTab` and
 * `openTabGroup`). Non-SW action types, other triggers and disabled routines
 * are dropped, and a routine with no SW-firable action is omitted. Only `id`,
 * `name`, `trigger` (type, time, days, url) and the reduced `actions` are kept:
 * `city`/`level`/`charging`/`icon`/`color` are not mirrored. Every returned
 * object is freshly allocated.
 *
 * @param {Object[]} routines Normalized routines (see `normalizeRoutines`).
 * @returns {Object[]} The reduced routines for the schedule mirror.
 */
export function reduceRoutinesForSw(routines) {
  if (!Array.isArray(routines)) return [];
  const out = [];
  for (const routine of routines) {
    if (!routine || routine.enabled === false) continue;
    if (routine.trigger?.type !== 'schedule' && routine.trigger?.type !== 'app') continue;
    const actions = (Array.isArray(routine.actions) ? routine.actions : [])
      .filter((a) => a && SW_ROUTINE_ACTION_TYPES.includes(a.type))
      .map((a) => ({
        type: a.type,
        params:
          a.params && typeof a.params === 'object' && !Array.isArray(a.params)
            ? { ...a.params }
            : {},
      }));
    if (actions.length === 0) continue;
    out.push({
      id: routine.id,
      name: routine.name,
      trigger: {
        type: routine.trigger.type,
        time: routine.trigger.time,
        days: Array.isArray(routine.trigger.days) ? [...routine.trigger.days] : [],
        url: typeof routine.trigger.url === 'string' ? routine.trigger.url : '',
      },
      actions,
    });
  }
  return out;
}

/**
 * Whether a `schedule` trigger is due at `date`: the trigger's `time` equals
 * the date's local `HH:MM` and the date's weekday is in `trigger.days`.
 * Returns `false` for non-schedule triggers or malformed times.
 *
 * @param {{ type?: string, time?: string|null, days?: number[] }} trigger
 *   A normalized routine trigger.
 * @param {Date} date The instant to test.
 * @returns {boolean} True when the schedule trigger should fire at `date`.
 */
export function isRoutineScheduleDue(trigger, date) {
  if (!trigger || trigger.type !== 'schedule') return false;
  if (typeof trigger.time !== 'string' || !isValidTime(trigger.time)) return false;
  const days = Array.isArray(trigger.days) ? trigger.days : [];
  if (!days.includes(date.getDay())) return false;
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}` === trigger.time;
}

/**
 * The next `Date` strictly after `now` at which a `schedule` trigger is due, or
 * `null` when there is none. Mirrors `isRoutineScheduleDue` exactly (same `days`
 * and `time` handling, including an empty `days` list, which means the trigger
 * never fires): it scans today, then up to seven more days, and returns the
 * first candidate `isRoutineScheduleDue` accepts.
 *
 * @param {{ type?: string, time?: string|null, days?: number[] }} trigger
 *   A normalized routine trigger.
 * @param {Date} now The instant to scan forward from.
 * @returns {Date|null} The next due instant, or `null` when none.
 */
export function nextScheduleRun(trigger, now = new Date()) {
  if (!trigger || trigger.type !== 'schedule') return null;
  if (typeof trigger.time !== 'string' || !isValidTime(trigger.time)) return null;

  const [hours, minutes] = trigger.time.split(':').map(Number);
  for (let offset = 0; offset <= 7; offset++) {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      hours,
      minutes,
      0,
      0,
    );
    if (candidate <= now) continue;
    if (isRoutineScheduleDue(trigger, candidate)) return candidate;
  }
  return null;
}

/**
 * Format a next-run instant relative to `now`: `Today 09:00`, `Tomorrow 09:00`
 * or `Mon 09:00` (weekday short name, HH:mm). Returns '' for a null date.
 *
 * @param {Date|null} date The next-run instant (or null).
 * @param {Date} now The reference instant.
 * @returns {string} A short human label.
 */
export function formatNextRun(date, now = new Date()) {
  if (!date) return '';
  const d = dayjs(date);
  const n = dayjs(now);
  const diffDays = d.startOf('day').diff(n.startOf('day'), 'day');
  const time = d.format('HH:mm');
  if (diffDays === 0) return `Today ${time}`;
  if (diffDays === 1) return `Tomorrow ${time}`;
  return `${d.format('ddd')} ${time}`;
}

/**
 * Human status line for a routine row: `Off` when `routine.enabled` is false,
 * `Next <formatNextRun>` for schedule triggers, `Ran <ageLabel>` when
 * `lastRunAt` is set, else `Never ran`.
 *
 * @param {{ routine?: Object, lastRunAt?: number|null, nextRun?: Date|null,
 *   ageLabel?: string, now?: Date }} args
 * @returns {string} The status line.
 */
export function routineStatus({ routine, lastRunAt, nextRun, ageLabel, now = new Date() }) {
  if (routine?.enabled === false) return 'Off';
  if (routine?.trigger?.type === 'schedule') return `Next ${formatNextRun(nextRun, now)}`;
  if (lastRunAt) return `Ran ${ageLabel}`;
  return 'Never ran';
}

/**
 * Whether a `location` trigger is due for the current reverse-geocoded `city`:
 * the trigger's stored city matches the current city (case-insensitive, both
 * trimmed). Returns `false` for non-location triggers, an empty stored city or
 * an empty current city.
 *
 * @param {{ type?: string, city?: string }} trigger A normalized routine trigger.
 * @param {string} city The current city name.
 * @returns {boolean} True when the location trigger should fire.
 */
export function isRoutineLocationDue(trigger, city) {
  if (!trigger || trigger.type !== 'location') return false;
  const expected = typeof trigger.city === 'string' ? trigger.city.trim().toLowerCase() : '';
  const current = typeof city === 'string' ? city.trim().toLowerCase() : '';
  return expected !== '' && expected === current;
}

/**
 * Whether a `battery` trigger is due: `level` is at or below the trigger's
 * `level` threshold and, when `trigger.charging` is an explicit boolean, the
 * current `charging` state matches. Returns `false` for non-battery triggers or
 * when either level is missing/not a number.
 *
 * @param {{ type?: string, level?: number|null, charging?: boolean }} trigger
 *   A normalized routine trigger.
 * @param {number} level The current battery level (0-100).
 * @param {boolean} charging Whether the device is currently charging.
 * @returns {boolean} True when the battery trigger should fire.
 */
export function isRoutineBatteryDue(trigger, level, charging) {
  if (!trigger || trigger.type !== 'battery') return false;
  if (typeof trigger.level !== 'number') return false;
  if (typeof level !== 'number') return false;
  if (level > trigger.level) return false;
  if (typeof trigger.charging === 'boolean' && charging !== trigger.charging) return false;
  return true;
}

/**
 * Normalize a URL (or bare host string) to a comparable hostname: lowercase,
 * `www.` stripped, protocol/path/query/port dropped. Uses `new URL(...)`
 * hostname when the value parses as a URL, and falls back to the raw trimmed
 * string (lowercased, `www.` stripped) when it does not. Returns '' for
 * non-strings and values that normalize to nothing.
 *
 * @param {string} value A URL or host string.
 * @returns {string} The normalized hostname ('' when absent).
 */
function normalizeHost(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  let host;
  try {
    host = new URL(trimmed).hostname;
  } catch {
    host = trimmed;
  }
  host = host.toLowerCase();
  if (host.startsWith('www.')) host = host.slice(4);
  return host;
}

/**
 * Whether an `app` trigger matches a tab URL: the trigger's hostname equals the
 * tab URL's hostname, or the tab URL is a subdomain of it (so `github.com`
 * also matches `gist.github.com`), case-insensitive. Both sides are normalized
 * via `normalizeHost` (lowercase, `www.` stripped, protocol/path/query dropped).
 * Returns `false` for non-app triggers or an empty trigger/tab host. Pure: no
 * DOM, storage or timers.
 *
 * @param {{ type?: string, url?: string }} trigger A normalized routine trigger.
 * @param {string} tabUrl The active tab's URL.
 * @returns {boolean} True when the app trigger matches the tab URL.
 */
export function isAppTriggerMatch(trigger, tabUrl) {
  if (!trigger || trigger.type !== 'app') return false;
  const expected = normalizeHost(trigger.url);
  const actual = normalizeHost(tabUrl);
  if (!expected || !actual) return false;
  return actual === expected || actual.endsWith('.' + expected);
}
