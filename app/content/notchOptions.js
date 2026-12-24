/**
 * notchOptions.js
 *
 * Settings-only Notch metadata: the full per-module option specs (keys, types
 * and choices for the settings panel) plus the symbols the settings tab needs
 * to lay out the module list. Their words are in components/settings/copy/notch.js.
 *
 * This is split from `notchModel.js` so the content script never ships the
 * settings specs. The runtime defaults live in `notchModel.js` as
 * `OPTION_DEFAULTS` (single source of truth for `optionValue`); the `def` on
 * each spec below must stay in sync with it.
 */

import { MODULE_REGISTRY, packRows, LAYOUT, optionValue } from './notchModel';

const seg = (...vals) => vals.map((v) => ({ label: String(v), value: v }));

export { MODULE_IDS } from '../constants/notch';

/** Per-module options. Each module exposes at most three controls. */
export const MODULE_OPTIONS = {
  pomodoro: [{ key: 'start', type: 'toggle', def: true }],
  topSites: [{ key: 'count', type: 'seg', options: seg(3, 4, 5, 6), def: 3 }],
  tasks: [
    { key: 'count', type: 'seg', options: seg(1, 2), def: 1 },
    { key: 'dueOnly', type: 'toggle', def: false },
  ],
  events: [{ key: 'count', type: 'seg', options: seg(1, 2), def: 1 }],
  alerts: [{ key: 'count', type: 'seg', options: seg(1, 2), def: 1 }],
  // The date choices are words, so copy/notch.js holds them with their values.
  date: [{ key: 'format', type: 'seg', def: 'both' }],
  actions: [
    { key: 'save', type: 'toggle', def: true },
    { key: 'watch', type: 'toggle', def: true },
    { key: 'block', type: 'toggle', def: true },
  ],
};

/** Modules that take space only while they are active. Settings packs without them. */
export const TRANSIENT = ['alerts', 'media', 'budget', 'countdown'];

/**
 * Index in the ordered module list where "More" starts on a typical screen,
 * assuming the persistent modules have content and the transient ones do not.
 * Equals active.length when everything fits in one row. The page tools ("actions")
 * never move there, wherever they are in the list.
 */
export function moreFrom(active, options, density) {
  // The idle focus timer is persistent only while its start button is on.
  const persistent = (id) =>
    !TRANSIENT.includes(id) && (id !== 'pomodoro' || optionValue(options, 'pomodoro', 'start'));
  const p = packRows(active, {}, options, null, LAYOUT.maxWidth, persistent, density);
  return p.rows.length > 1 ? active.indexOf(p.rows[1][0]) : active.length;
}
