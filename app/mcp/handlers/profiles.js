/**
 * Local MCP handlers for the "profiles" tool group.
 *
 * Runs in the service worker (`app/bg.js` context). Reads the
 * `um_profile_schedules` mirror and the active-id mirror. `activate_profile`
 * mirrors the `runScheduleEvaluation` write in `app/bg.js` (it cannot call the
 * page-side `applier.applyProfile`, which imports zustand).
 *
 * @since 4.13.0
 */

import { STORAGE_KEYS } from '../../constants/storageKeys';
import { syncProfileBlocking } from '../../profiles/blocking';
import { isActiveProfileStrict } from '../../profiles/strict';
import { DEFAULT_PROFILE_ID } from '../../profiles/defaults';
import { track, TELEMETRY_EVENTS } from '../../utilities/telemetry';
import { chromeLocal } from './storage';

/** Map a schedule-mirror slice to the MCP profile shape. */
export function mapProfilesForMcp(scheduleSlice, activeId) {
  if (!Array.isArray(scheduleSlice)) return [];
  return scheduleSlice.map((p) => ({
    id: p?.id,
    name: p?.name ?? p?.id ?? '',
    isDefault: p?.id === DEFAULT_PROFILE_ID,
    order: p?.order ?? 0,
    active: p?.id === activeId,
  }));
}

/** Resolve a profile id-or-name to its id, or null. */
export function resolveProfileId(scheduleSlice, profile) {
  if (!Array.isArray(scheduleSlice) || typeof profile !== 'string') return null;
  const q = profile.trim();
  if (!q) return null;
  const byId = scheduleSlice.find((p) => p?.id === q);
  if (byId) return byId.id;
  const byName = scheduleSlice.find(
    (p) => (p?.name ?? '').trim().toLowerCase() === q.toLowerCase(),
  );
  return byName ? byName.id : null;
}

/**
 * `list_profiles`: the schedule mirror mapped to `{id,name,isDefault,order,active}`.
 * @since 4.13.0
 */
export async function listProfiles() {
  const storage = chromeLocal();
  const result = await storage.get([
    STORAGE_KEYS.PROFILE_SCHEDULES,
    STORAGE_KEYS.PROFILE_ACTIVE_ID,
  ]);
  const schedules = Array.isArray(result?.[STORAGE_KEYS.PROFILE_SCHEDULES])
    ? result[STORAGE_KEYS.PROFILE_SCHEDULES]
    : [];
  const activeId =
    typeof result?.[STORAGE_KEYS.PROFILE_ACTIVE_ID] === 'string'
      ? result[STORAGE_KEYS.PROFILE_ACTIVE_ID]
      : null;
  return mapProfilesForMcp(schedules, activeId);
}

/**
 * `activate_profile`: switch the active profile by id or name.
 * @since 4.13.0
 */
export async function activateProfile(args = {}) {
  const profile = args?.profile;
  if (typeof profile !== 'string' || !profile.trim()) {
    throw new Error('A profile to activate is required.');
  }

  const storage = chromeLocal();
  const result = await storage.get([
    STORAGE_KEYS.PROFILE_SCHEDULES,
    STORAGE_KEYS.PROFILE_ACTIVE_ID,
  ]);
  const schedules = Array.isArray(result?.[STORAGE_KEYS.PROFILE_SCHEDULES])
    ? result[STORAGE_KEYS.PROFILE_SCHEDULES]
    : [];

  const id = resolveProfileId(schedules, profile);
  if (!id) throw new Error(`Unknown profile: ${profile}`);

  const activeId =
    typeof result?.[STORAGE_KEYS.PROFILE_ACTIVE_ID] === 'string' && result[STORAGE_KEYS.PROFILE_ACTIVE_ID]
      ? result[STORAGE_KEYS.PROFILE_ACTIVE_ID]
      : DEFAULT_PROFILE_ID;

  const target = schedules.find((s) => s?.id === id);

  // Idempotent: switching to the already-active profile is a no-op.
  if (id === activeId) {
    return { id, name: target?.name ?? id };
  }

  // Refuse to switch away from a strict profile (documented tool contract).
  if (isActiveProfileStrict(activeId, schedules)) {
    throw new Error('Cannot switch profiles: the active profile is in strict mode.');
  }

  // Refuse to switch INTO a profile that has opted out of AI switching.
  if (target?.allowAiSwitch === false) {
    throw new Error(`Profile "${target.name ?? id}" does not allow AI switching.`);
  }

  await storage.set({
    [STORAGE_KEYS.PROFILE_ACTIVE_ID]: id,
    [STORAGE_KEYS.PROFILE_ACTIVE_BLOCKING]: {
      id,
      sites: target?.blocking?.sites ?? [],
      mode: target?.blocking?.mode ?? 'while-active',
    },
    [STORAGE_KEYS.PROFILE_ACTIVE_QUIET]: target?.quiet === true,
  });
  await syncProfileBlocking();
  track(TELEMETRY_EVENTS.PROFILE_SWITCHED, { source: 'mcp' });

  return { id, name: target?.name ?? id };
}
