/**
 * Profile applier: switch the active profile, idempotently and reversibly.
 *
 * This is the single entry point for activating a profile, whether triggered
 * by a user click (manual), the schedule, an MCP request, or a restore. The
 * switch order is explicit and every step is guarded so a failure never throws
 * into the UI: it is folded into the returned result object, which the
 * Snackbar (P2-03) consumes directly.
 *
 * @since 4.9.0
 */

import { emit, PROFILE_EVENTS } from './events';
import { useProfilesStore } from './useProfilesStore';
import { sendToServiceWorker } from '../utilities/chrome';
import { track, TELEMETRY_EVENTS } from '../utilities/telemetry';
import { STORAGE_KEYS } from '../constants/storageKeys';
import { nextScheduleBoundary } from './schedule';
import { isActiveProfileStrict } from './strict';

/** Where an activation came from. */
export const APPLY_SOURCES = Object.freeze({
  MANUAL: 'manual',
  SCHEDULE: 'schedule',
  MCP: 'mcp',
  RESTORE: 'restore',
  ROUTINE: 'routine',
});

/** The most recent real switch: { id, previousId }. Null when nothing to undo. */
let lastSwitch = null;

/** Build a failure result without propagating the throw. */
function fail(error, id, previousId) {
  const message = error instanceof Error ? error.message : String(error);
  return { ok: false, error: message, id, previousId };
}

/**
 * Mirror the active profile's blocking config to chrome.storage.local so the
 * service worker (which cannot read localStorage) can enforce profile blocks.
 * Fire-and-forget, like the store's own `activeId` mirror, and never fails an
 * activation. See `app/profiles/blocking.js` for the SW side.
 *
 * @param {object} profile The profile being activated (normalized ProfileDef).
 * @since 4.9.0
 */
function mirrorActiveBlocking(profile) {
  try {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    const blocking = profile?.blocking;
    const sites = Array.isArray(blocking?.sites) ? blocking.sites : [];
    const mode = blocking?.mode === 'until-schedule-ends' ? blocking.mode : 'while-active';
    const payload = { id: profile.id, sites, mode };
    return Promise.resolve(
      chrome.storage.local.set({ [STORAGE_KEYS.PROFILE_ACTIVE_BLOCKING]: payload }),
    ).catch(() => {});
  } catch {
    // Ignore: the blocking mirror is best-effort.
  }
}

/**
 * Make an edit to the profile in use take effect now, not at the next switch.
 * Under strict mode the live block list only grows: a removed site stays
 * blocked until the profile changes, so editing is not a way out.
 *
 * @param {object} before The profile as it was before the edit.
 */
export async function refreshActiveProfile(before) {
  const { activeId, profiles } = useProfilesStore.getState();
  if (before?.id !== activeId) return;
  const profile = profiles.find((candidate) => candidate.id === activeId);
  if (!profile || typeof chrome === 'undefined' || !chrome.storage?.local) return;
  try {
    let sites = profile.blocking?.sites ?? [];
    if (before.strict?.enabled) {
      const key = STORAGE_KEYS.PROFILE_ACTIVE_BLOCKING;
      const live = (await chrome.storage.local.get(key))?.[key];
      const kept = live?.id === activeId ? live.sites : before.blocking?.sites;
      sites = [...new Set([...(kept ?? []), ...sites])];
    }
    await mirrorActiveBlocking({ ...profile, blocking: { ...profile.blocking, sites } });
    sendToServiceWorker({ type: 'PROFILE_ACTIVATED', id: activeId });
  } catch {
    // Best effort: the next switch writes the list again.
  }
}

/**
 * Mirror the active profile's quiet flag to chrome.storage.local so the service
 * worker can suppress all notifications (and LookAway) while quiet is active.
 * Fire-and-forget, like `mirrorActiveBlocking`, and never fails an activation.
 *
 * @param {object} profile The profile being activated (normalized ProfileDef).
 * @since 4.9.0
 */
function mirrorActiveQuiet(profile) {
  try {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    Promise.resolve(
      chrome.storage.local.set({
        [STORAGE_KEYS.PROFILE_ACTIVE_QUIET]: profile?.quiet === true,
      }),
    ).catch(() => {});
  } catch {
    // Ignore: the quiet mirror is best-effort.
  }
}

/**
 * Arm a manual hold so the schedule (P3-02c) does not instantly override the
 * user's explicit choice. The hold lasts until the next schedule boundary.
 * When no profile has an enabled schedule (`nextScheduleBoundary` returns
 * null) nothing is written, so a manual switch on a schedule-less setup stays
 * schedule-free.
 *
 * @since 4.11.0
 */
function writeManualHold() {
  try {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    const untilTs = nextScheduleBoundary(useProfilesStore.getState().profiles, new Date());
    if (untilTs === null) return;
    Promise.resolve(
      chrome.storage.local.set({ [STORAGE_KEYS.PROFILE_HOLD]: { untilTs } }),
    ).catch(() => {});
  } catch {
    // Ignore: the hold is best-effort.
  }
}

/**
 * Activate a profile by id.
 *
 * Order: (1) validate the id exists; (2) set the active id via the store
 * (which mirrors it to `chrome.storage.local`), and mirror the profile's
 * blocking config and quiet flag for the service worker; (3) notify the service
 * worker;
 * (4) emit the change event; (5) record telemetry with only `{ source }`.
 *
 * Applying the already-active id is a no-op: it returns `ok: true` with
 * `previousId` equal to the unchanged id and does not re-emit, re-notify or
 * re-track, so it can never loop.
 *
 * @param {string} id Profile id to activate.
 * @param {{ source?: string }} [options] Activation origin, one of
 *   `APPLY_SOURCES` (default `'manual'`).
 * @returns {{ ok: boolean, error?: string, id: string, previousId: string }}
 *   `previousId` is the id active before this call, so the UI can offer Undo.
 */
export function applyProfile(id, { source = APPLY_SOURCES.MANUAL } = {}) {
  const store = useProfilesStore.getState();
  const previousId = store.activeId;

  // Idempotence: applying the already-active id changes nothing.
  if (id === previousId) {
    return { ok: true, id, previousId };
  }

  // Strict mode: a strict active profile cannot be switched away from. Refuse
  // before any side effect (no set-active, no mirror, no notify, no emit, no
  // track) so manual, schedule, MCP and restore sources are all blocked. The
  // escape hatch (Settings) disables strict via `updateProfile`, after which a
  // normal switch works. Switching INTO a strict profile is unaffected: here
  // the CURRENT profile (previousId) is the one checked, and it is non-strict.
  if (isActiveProfileStrict(previousId, store.profiles)) {
    return { ok: false, id, previousId, error: 'strict' };
  }

  // (1) Validate the id exists.
  const profile = store.profiles.find((candidate) => candidate.id === id);
  if (!profile) {
    return { ok: false, error: `Unknown profile id: ${id}`, id, previousId };
  }

  // (2) Set the active id (the store mirrors it to chrome.storage.local).
  try {
    store.setActiveId(id);
  } catch (error) {
    return fail(error, id, previousId);
  }

  // (2b) Mirror the blocking config for the service worker (fire-and-forget).
  mirrorActiveBlocking(profile);

  // (2c) Mirror the quiet flag for the service worker (fire-and-forget).
  mirrorActiveQuiet(profile);

  // (2d) A manual switch arms a hold so the schedule does not override it.
  if (source === APPLY_SOURCES.MANUAL) {
    writeManualHold();
  }

  // (3) Notify the service worker. Guarded: safe when no receiver exists yet.
  try {
    sendToServiceWorker({ type: 'PROFILE_ACTIVATED', id, source, previousId });
  } catch (error) {
    return fail(error, id, previousId);
  }

  // (4) Emit the change event for UI stores.
  try {
    emit(PROFILE_EVENTS.CHANGED, { id, source, previousId });
  } catch (error) {
    return fail(error, id, previousId);
  }

  // (5) Record telemetry: the source only, never PII.
  try {
    track(TELEMETRY_EVENTS.PROFILE_SWITCHED, { source });
  } catch (error) {
    return fail(error, id, previousId);
  }

  // Only a real switch arms the undo buffer.
  lastSwitch = { id, previousId };

  return { ok: true, id, previousId };
}

/**
 * Restore the id active before the most recent switch. One-shot: after an
 * undo the buffer is cleared, so a second call reports nothing to undo.
 *
 * @returns {{ ok: boolean, error?: string, id: string|null, previousId: string|null }}
 */
export function undoLastApply() {
  if (!lastSwitch) {
    return { ok: false, error: 'Nothing to undo', id: null, previousId: null };
  }
  const { previousId } = lastSwitch;
  lastSwitch = null;
  const result = applyProfile(previousId, { source: APPLY_SOURCES.RESTORE });
  // One-shot: never let the restore re-arm the undo buffer.
  lastSwitch = null;
  return result;
}
