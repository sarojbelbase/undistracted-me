/**
 * Active profile reads for React and non-React contexts.
 *
 * `useActiveProfile()` is the React/Preact hook: it subscribes to the profiles
 * store and returns the active `ProfileDef` (or the Default).
 * `getActiveProfileSync()` is the synchronous equivalent for non-React code: it
 * reads the persisted state and returns the active profile or the Default.
 *
 * @since 4.9.0
 */

import { useProfilesStore } from './useProfilesStore';
import { createDefaultProfile, DEFAULT_PROFILE_ID } from './defaults';
import { migrateProfilesState } from './migrate';
import { STORAGE_KEYS } from '../constants/storageKeys';
import { isProfileStrict } from './strict';

/** Find the active profile in a list, falling back to Default. */
function findActive(profiles, activeId) {
  return (
    profiles.find((p) => p.id === activeId) ??
    profiles.find((p) => p.id === DEFAULT_PROFILE_ID) ??
    createDefaultProfile()
  );
}

/**
 * The active `ProfileDef`, subscribing to the profiles store. Falls back to
 * the Default profile when the active id is missing or unknown.
 *
 * @returns {import('./schema').ProfileDef} The active profile.
 */
export function useActiveProfile() {
  const profiles = useProfilesStore((s) => s.profiles);
  const activeId = useProfilesStore((s) => s.activeId);
  return findActive(profiles, activeId);
}

/**
 * Whether the active profile has strict mode enabled. Subscribes to the
 * profiles store and falls back to the Default profile (which is never strict)
 * when the active id is missing or unknown.
 *
 * @returns {boolean}
 * @since 4.11.0
 */
export function useActiveProfileStrict() {
  return isProfileStrict(useActiveProfile());
}

/**
 * Synchronous read of the active profile for non-React contexts.
 *
 * `chrome.storage.local` has no synchronous read API, so the active id and
 * profile list are read from `localStorage` (the profiles store's persist key).
 * The `um_profile_active` mirror is written by the store for asynchronous
 * consumers (the service worker) and stays consistent with the persisted value.
 *
 * @returns {import('./schema').ProfileDef} The active profile, or the Default
 *   when nothing is active.
 */
export function getActiveProfileSync() {
  let raw = null;
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROFILES) || 'null');
    raw = stored?.state ?? stored;
  } catch {
    raw = null;
  }
  const { profiles, activeId } = migrateProfilesState(raw);
  return findActive(profiles, activeId);
}
