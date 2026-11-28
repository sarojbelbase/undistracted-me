/**
 * Strict-mode helpers.
 *
 * `isProfileStrict` and `isActiveProfileStrict` are pure: no React, no DOM, no
 * storage, no dayjs. `getActiveProfileStrictFromStorage` is the single
 * chrome-touching export (guarded and async), used by contexts that have no
 * profiles store (the blocked page and the service worker).
 *
 * @since 4.11.0
 */

import { STORAGE_KEYS } from '../constants/storageKeys';

/**
 * Whether a profile has strict mode enabled.
 *
 * @param {object|undefined} profile A normalized `ProfileDef` (or mirror slice).
 * @returns {boolean} True only when `profile.strict.enabled` is exactly `true`.
 */
export function isProfileStrict(profile) {
  return profile?.strict?.enabled === true;
}

/**
 * Whether the active profile (looked up by id) has strict mode enabled.
 *
 * @param {string} activeId The active profile id.
 * @param {object[]|undefined} profiles The profile list (or mirror slice).
 * @returns {boolean} False when the id is absent from the list.
 */
export function isActiveProfileStrict(activeId, profiles) {
  const active = (profiles ?? []).find((p) => p.id === activeId);
  return isProfileStrict(active);
}

/**
 * Resolve whether the active profile is strict from the chrome.storage.local
 * mirrors (`um_profile_schedules` + `um_profile_active`), for contexts without
 * the profiles store. Resolves `false` when chrome is unavailable or the
 * mirrors are missing.
 *
 * @returns {Promise<boolean>}
 */
export async function getActiveProfileStrictFromStorage() {
  try {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return false;
    const result = await chrome.storage.local.get([
      STORAGE_KEYS.PROFILE_SCHEDULES,
      STORAGE_KEYS.PROFILE_ACTIVE_ID,
    ]);
    const schedules = result[STORAGE_KEYS.PROFILE_SCHEDULES] ?? [];
    const activeId = result[STORAGE_KEYS.PROFILE_ACTIVE_ID];
    return isActiveProfileStrict(activeId, schedules);
  } catch {
    return false;
  }
}
