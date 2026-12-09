/**
 * notchOptions.js
 *
 * Settings-only Notch metadata: the full per-module option specs (labels and
 * choices for the settings panel) plus the symbols the settings tab needs to
 * lay out the module list.
 *
 * This is split from `notchModel.js` so the content script never ships the
 * settings labels. The runtime defaults live in `notchModel.js` as
 * `OPTION_DEFAULTS` (single source of truth for `optionValue`); the `def` on
 * each spec below must stay in sync with it.
 */

import { MODULE_REGISTRY, packRows, LAYOUT, optionValue } from './notchModel';

const seg = (...vals) => vals.map((v) => ({ label: String(v), value: v }));

/** Every module id, in registry order. */
export const MODULE_IDS = Object.keys(MODULE_REGISTRY);

/** Per-module options. Each module exposes at most three controls. */
export const MODULE_OPTIONS = {
  pomodoro: [{ key: 'start', label: 'Start button when idle', type: 'toggle', def: true }],
  topSites: [{ key: 'count', label: 'Sites', type: 'seg', options: seg(3, 4, 5, 6), def: 3 }],
  tasks: [
    { key: 'count', label: 'Tasks shown', type: 'seg', options: seg(1, 2), def: 1 },
    { key: 'dueOnly', label: 'Only due and overdue', type: 'toggle', def: false },
  ],
  events: [{ key: 'count', label: 'Events shown', type: 'seg', options: seg(1, 2), def: 1 }],
  bookmarks: [{ key: 'count', label: 'Bookmarks shown', type: 'seg', options: seg(1, 2), def: 2 }],
  alerts: [{ key: 'count', label: 'Alerts shown', type: 'seg', options: seg(1, 2), def: 1 }],
  date: [
    {
      key: 'format',
      label: 'Show',
      type: 'seg',
      options: [
        { label: 'Both', value: 'both' },
        { label: 'Nepali', value: 'ne' },
        { label: 'English', value: 'en' },
      ],
      def: 'both',
    },
  ],
  actions: [
    { key: 'save', label: 'Save to Pocket', type: 'toggle', def: true },
    { key: 'watch', label: 'Watch this page', type: 'toggle', def: true },
    { key: 'hide', label: 'Hide on this site', type: 'toggle', def: true },
  ],
};

/** Modules that take space only while they are active. Settings packs without them. */
export const TRANSIENT = ['alerts', 'media', 'budget', 'countdown'];

/**
 * Index in the ordered module list where "More" starts on a typical screen,
 * assuming the persistent modules have content and the transient ones do not.
 * Equals active.length when everything fits in one row.
 */
export function moreFrom(active, options, density) {
  // The idle focus timer is persistent only while its start button is on.
  const persistent = (id) =>
    !TRANSIENT.includes(id) && (id !== 'pomodoro' || optionValue(options, 'pomodoro', 'start'));
  const p = packRows(active, {}, options, null, LAYOUT.maxWidth, persistent, density);
  return p.rows.length > 1 ? active.indexOf(p.rows[1][0]) : active.length;
}
