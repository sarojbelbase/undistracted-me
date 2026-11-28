/**
 * First-run migration for the Profiles store.
 *
 * Existing users who have never touched Profiles have no stored profile list.
 * On first load we create exactly one Default profile (equal to today's setup:
 * no overrides, so `resolveEffective` returns base settings unchanged) and mark
 * it active. Running the migration twice is idempotent and always yields the
 * same single Default.
 *
 * Keep this module pure: no React, no DOM, no storage, no dayjs.
 *
 * @since 4.9.0
 */

import { createDefaultProfile, DEFAULT_PROFILE_ID } from './defaults';
import { normalizeProfile } from './schema';

/**
 * Canonicalize raw profile state into a valid `{ profiles, activeId }`.
 *
 * Accepts a `{ profiles, activeId }` object, a bare profiles array or
 * null/undefined for a fresh user. Every entry is normalized, duplicates are
 * dropped by id, exactly one Default profile is guaranteed and the active id
 * is validated (falling back to `default`). The result is deterministic, so
 * running it twice on the same input yields the same output.
 *
 * @param {unknown} raw Raw persisted profile state.
 * @returns {{ profiles: import('./schema').ProfileDef[], activeId: string }}
 *   A normalized state with at least one (Default) profile and a valid active id.
 */
export function migrateProfilesState(raw) {
  const source =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? raw
      : { profiles: Array.isArray(raw) ? raw : null, activeId: undefined };

  const profiles = [];
  if (Array.isArray(source.profiles)) {
    for (const entry of source.profiles) {
      const normalized = normalizeProfile(entry);
      if (normalized && !profiles.some((p) => p.id === normalized.id)) {
        profiles.push(normalized);
      }
    }
  }

  // Guarantee exactly one Default profile exists.
  if (!profiles.some((p) => p.id === DEFAULT_PROFILE_ID)) {
    profiles.unshift(createDefaultProfile());
  }

  const activeId =
    typeof source.activeId === 'string' && profiles.some((p) => p.id === source.activeId)
      ? source.activeId
      : DEFAULT_PROFILE_ID;

  return { profiles, activeId };
}
