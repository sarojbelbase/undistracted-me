/**
 * Pure helpers for the Profile Studio sections appended in P3-01b (Focus,
 * LookAway, Schedule). Extracted so the tri-state and schedule-day mappings are
 * unit-testable without mounting the Studio.
 *
 * Keep this module pure: no React, no DOM, no storage, no dayjs.
 *
 * @since 4.11.0
 */

/**
 * Map a boolean|undefined leaf (the inherit convention: `undefined` = inherit
 * from base) to a tri-state segment value: `'inherit' | 'on' | 'off'`.
 *
 * @param {boolean|undefined} value Leaf value.
 * @returns {'inherit'|'on'|'off'} Segment value.
 */
export function triStateFromBoolean(value) {
  if (value === undefined) return 'inherit';
  return value ? 'on' : 'off';
}

/**
 * Map a tri-state segment value back to a boolean|undefined leaf.
 *
 * @param {string} value `'inherit' | 'on' | 'off'`.
 * @returns {boolean|undefined} `undefined` for inherit, else a boolean.
 */
export function booleanFromTriState(value) {
  if (value === 'inherit') return undefined;
  return value === 'on';
}

/**
 * Toggle a day number (0-6, 0 = Sunday) in a schedule days array, returning a
 * fresh, ascending-sorted array. Never mutates the input.
 *
 * @param {number[]|undefined} days Current enabled days.
 * @param {number} day Day number to toggle.
 * @returns {number[]} A new sorted days array.
 */
export function toggleScheduleDay(days, day) {
  const list = Array.isArray(days) ? days : [];
  if (list.includes(day)) return list.filter((d) => d !== day);
  return [...list, day].sort((a, b) => a - b);
}
