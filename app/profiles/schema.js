/**
 * Profiles schema: `ProfileDef` shape, constants and a validation/normalization
 * helper.
 *
 * A profile is a device-local set of overrides layered over the user's base
 * settings by `app/profiles/resolve.js`. The core rule is "overlay, do not
 * mutate": a profile only describes the deltas, never rewrites base settings.
 *
 * Inherit convention: a leaf toggle that is `undefined` (or absent) means
 * "inherit from the base setting". Only an explicit `true`/`false` overrides.
 * Object-shaped fields use their own markers: `focus.bg` is `{ inherit: true }`
 * and `lookAway.mode` is `'inherit'` (see `.docs/DESIGN-PROFILES.md`).
 *
 * Keep this module pure: no React, no DOM, no storage, no dayjs.
 *
 * @since 4.9.0
 */

import { ACCENT_COLORS } from '../constants/accents';
import { normalizeRoutines } from './routines';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Accent colour names a profile may use (mirrors `ACCENT_COLORS` order). */
export const PROFILE_COLORS = ACCENT_COLORS.map((c) => c.name);

/**
 * Small fixed set of profile icons. Names map to react-bootstrap-icons glyphs in
 * the UI layer (`.docs/DESIGN-PROFILES.md` section 2.1); this module keeps only
 * the names so it stays dependency free.
 */
export const PROFILE_ICONS = [
  'briefcase',
  'book',
  'person',
  'search',
  'moon',
  'heart',
  'star',
  'home',
  'music',
  'gamepad',
];

/** Valid site-blocking modes for `ProfileDef.blocking.mode`. */
export const BLOCKING_MODES = ['while-active', 'until-schedule-ends'];

/** Valid look-away modes. `inherit` falls back to the base setting. */
export const LOOK_AWAY_MODES = ['inherit', 'on', 'off'];

/** Focus panel toggle keys (left zone panels), in display order. */
export const FOCUS_PANEL_KEYS = ['pomodoro', 'event', 'occasion', 'stock', 'spotify'];

/** Focus top info-item keys (weather strip and screen time), in display order. */
export const FOCUS_TOP_KEYS = ['weatherIcon', 'weatherTemp', 'date', 'year', 'screenTime'];

// ─── Shape ────────────────────────────────────────────────────────────────────

/**
 * A device-local profile overlaid on base settings.
 *
 * @typedef {Object} ProfileDef
 * @property {string} id                       Stable id, e.g. `prof_ab12cd`.
 * @property {string} name                     Display name, e.g. `Work`.
 * @property {string} color                    Name from `ACCENT_COLORS`.
 * @property {string} icon                     Name from `PROFILE_ICONS`.
 * @property {number} order                    Display and schedule priority.
 * @property {boolean} isDefault               True for the built-in Default profile.
 * @property {boolean} tintCanvas              Whether the profile tints the canvas.
 * @property {Object} blocking                 Site blocking overrides.
 * @property {string[]} blocking.sites         Domains blocked while this profile applies.
 * @property {('while-active'|'until-schedule-ends')} blocking.mode
 * @property {Object} widgets                  Widget visibility/layout overrides.
 * @property {string[]|'all'} widgets.visible  Instance ids to show, or `'all'`.
 * @property {Object<string, Object>} widgets.layouts Per-instance geometry.
 * @property {Object} focus                    Focus Mode overrides.
 * @property {Object<string, boolean|undefined>} focus.panels Panel toggles (inherits when `undefined`).
 * @property {boolean|undefined} focus.searchBar
 * @property {boolean|undefined} focus.tasks
 * @property {boolean|undefined} focus.greeting
 * @property {boolean|undefined} focus.worldClocks
 * @property {Object<string, boolean|undefined>} focus.top Top info-item toggles.
 * @property {Object} focus.bg                 Background override (`{ inherit: true }` or `{ inherit: false, ... }`).
 * @property {Object} lookAway                 Look-away overrides.
 * @property {('inherit'|'on'|'off')} lookAway.mode
 * @property {number|undefined} lookAway.interval Minutes between reminders.
 * @property {boolean|undefined} quiet         Suppresses notifications and look away.
 * @property {Object} schedule                 Schedule overrides.
 * @property {boolean} schedule.enabled
 * @property {number[]} schedule.days          Days of the week (0-6).
 * @property {string|null} schedule.start      `HH:MM` start, or `null`.
 * @property {string|null} schedule.end        `HH:MM` end, or `null`.
 * @property {Object[]} routines               Routines scoped to this profile
 *                                             (see `app/profiles/routines.js`).
 * @property {Object} strict                   Strict mode overrides.
 * @property {boolean} strict.enabled
 * @property {boolean} allowAiSwitch           Whether AI may switch to/from this profile.
 * @property {number} updatedAt                Last-edit epoch ms (0 = never edited).
 */

// ─── Normalization helpers ────────────────────────────────────────────────────

/** Coerce an arbitrary value to a boolean or `undefined` (inherit). */
function booleanOrUndefined(value) {
  return typeof value === 'boolean' ? value : undefined;
}

function normalizePanels(panels) {
  const source = panels && typeof panels === 'object' ? panels : {};
  const out = {};
  for (const key of FOCUS_PANEL_KEYS) out[key] = booleanOrUndefined(source[key]);
  return out;
}

function normalizeTop(top) {
  const source = top && typeof top === 'object' ? top : {};
  const out = {};
  for (const key of FOCUS_TOP_KEYS) out[key] = booleanOrUndefined(source[key]);
  return out;
}

function normalizeBg(bg) {
  const source = bg && typeof bg === 'object' ? bg : {};
  if (source.inherit === false) return { ...source, inherit: false };
  return { inherit: true };
}

function normalizeFocus(focus) {
  const source = focus && typeof focus === 'object' ? focus : {};
  return {
    panels: normalizePanels(source.panels),
    searchBar: booleanOrUndefined(source.searchBar),
    tasks: booleanOrUndefined(source.tasks),
    greeting: booleanOrUndefined(source.greeting),
    worldClocks: booleanOrUndefined(source.worldClocks),
    top: normalizeTop(source.top),
    bg: normalizeBg(source.bg),
  };
}

function normalizeLookAway(lookAway) {
  const source = lookAway && typeof lookAway === 'object' ? lookAway : {};
  const mode = LOOK_AWAY_MODES.includes(source.mode) ? source.mode : 'inherit';
  const interval =
    typeof source.interval === 'number' && Number.isFinite(source.interval) && source.interval > 0
      ? source.interval
      : undefined;
  return { mode, interval };
}

function normalizeBlocking(blocking) {
  const source = blocking && typeof blocking === 'object' ? blocking : {};
  const sites = Array.isArray(source.sites)
    ? source.sites.filter((s) => typeof s === 'string').map((s) => s.trim()).filter(Boolean)
    : [];
  const mode = BLOCKING_MODES.includes(source.mode) ? source.mode : 'while-active';
  return { sites, mode };
}

function normalizeWidgets(widgets) {
  const source = widgets && typeof widgets === 'object' ? widgets : {};
  const visible =
    source.visible === 'all' || Array.isArray(source.visible)
      ? Array.isArray(source.visible)
        ? source.visible.filter((id) => typeof id === 'string')
        : 'all'
      : 'all';
  const layouts = source.layouts && typeof source.layouts === 'object' ? { ...source.layouts } : {};
  return { visible, layouts };
}

function normalizeSchedule(schedule) {
  const source = schedule && typeof schedule === 'object' ? schedule : {};
  const days = Array.isArray(source.days)
    ? source.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    : [];
  return {
    enabled: source.enabled === true,
    days,
    start: typeof source.start === 'string' && source.start ? source.start : null,
    end: typeof source.end === 'string' && source.end ? source.end : null,
  };
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Normalize a raw profile into a valid, fresh `ProfileDef`.
 *
 * Returns `null` when the input is not a plain object or lacks a non-empty
 * string `id`. Every returned object and nested array/object is newly allocated,
 * so the result never shares references with the input. Leaf toggles that are
 * absent or not boolean become `undefined` (inherit) rather than a default, so
 * normalization never invents overrides.
 *
 * @param {unknown} input Raw profile data.
 * @returns {ProfileDef|null} A fresh, normalized profile, or `null` if invalid.
 */
export function normalizeProfile(input) {
  if (input == null || typeof input !== 'object' || Array.isArray(input)) return null;
  const id = typeof input.id === 'string' && input.id.trim() ? input.id.trim() : null;
  if (!id) return null;

  return {
    id,
    name: typeof input.name === 'string' && input.name.trim() ? input.name.trim() : 'Profile',
    color: PROFILE_COLORS.includes(input.color) ? input.color : 'Cocoa',
    icon: PROFILE_ICONS.includes(input.icon) ? input.icon : 'person',
    order: Number.isInteger(input.order) ? input.order : 0,
    isDefault: input.isDefault === true,
    tintCanvas: input.tintCanvas === true,
    blocking: normalizeBlocking(input.blocking),
    widgets: normalizeWidgets(input.widgets),
    focus: normalizeFocus(input.focus),
    lookAway: normalizeLookAway(input.lookAway),
    quiet: booleanOrUndefined(input.quiet),
    schedule: normalizeSchedule(input.schedule),
    routines: normalizeRoutines(input.routines),
    strict: { enabled: input.strict?.enabled === true },
    allowAiSwitch: input.allowAiSwitch !== false,
    updatedAt: Number.isFinite(input.updatedAt) ? input.updatedAt : 0,
  };
}

/**
 * Whether `input` normalizes into a valid `ProfileDef`.
 *
 * @param {unknown} input Raw profile data.
 * @returns {boolean} True when `normalizeProfile` would return a non-null result.
 */
export function isValidProfile(input) {
  return normalizeProfile(input) !== null;
}
