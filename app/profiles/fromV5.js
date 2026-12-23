/**
 * Coming from the earlier profiles (4.9 to 5.3), which were sets of overrides on
 * one shared setup. The setup stays and becomes the first profile. Their
 * routines are kept, everything else about them goes.
 */
import { STORAGE_KEYS } from '../constants/storageKeys';
import { normalizeRoutines } from './routines';

const OLD_PROFILES = 'undistracted_profiles';
/** Left behind by the earlier profiles and sync. `sync_merge_meta` is still read once. */
const OLD_LOCAL = [
  OLD_PROFILES, 'um_profile_hint_seen', 'sync_fingerprint', 'sync_timestamps', 'sync_version',
  'sync_last_check', 'sync_device_info', 'sync_device_id', 'notes_index', 'notes_deleted', 'drive_sync_connected',
];
const OLD_MIRRORS = [
  'um_profile_active', 'um_profile_active_blocking', 'um_profile_active_quiet',
  'um_profile_schedules', 'um_profile_hold', 'um_profile_schedule_activated',
];

/** A routine without the steps that pointed at an earlier profile. */
const withoutOldSteps = (routine) => ({
  ...routine,
  actions: routine.actions.filter((action) => action.type !== 'activateProfile'),
});

/** Runs before anything reads routines. Safe to run again. */
export function migrateOldProfiles() {
  const raw = localStorage.getItem(OLD_PROFILES);
  if (raw === null) return;
  try {
    const old = JSON.parse(raw)?.state ?? {};
    const profiles = Array.isArray(old.profiles) ? old.profiles : [];
    // The profile in use first: for two copies of a routine, its copy counts.
    const ordered = [...profiles].sort((a, b) => (b?.id === old.activeId) - (a?.id === old.activeId));
    const routines = normalizeRoutines(ordered.flatMap((p) => p?.routines ?? []))
      .map(withoutOldSteps)
      .filter((routine) => routine.actions.length);
    if (routines.length && localStorage.getItem(STORAGE_KEYS.ROUTINES) === null) {
      localStorage.setItem(STORAGE_KEYS.ROUTINES, JSON.stringify(routines));
    }
  } catch { /* unreadable: there is nothing to keep */ }
  OLD_LOCAL.forEach((key) => localStorage.removeItem(key));
  globalThis.chrome?.storage?.local?.remove?.(OLD_MIRRORS);
}
