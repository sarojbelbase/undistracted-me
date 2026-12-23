/**
 * Profiles store.
 *
 * Single source of truth for the device-local profile definitions and the
 * active profile id. Persisted via Zustand `persist` to `localStorage` under
 * `STORAGE_KEYS.PROFILES`, mirroring `useSettingsStore`. The active id and the
 * active profile's quiet flag are also mirrored to `chrome.storage.local`
 * (device-local, NOT synced) so the service worker and non-React code can read
 * them. The mirror writes are guarded exactly like
 * `useSettingsStore._syncNotifications`.
 *
 * @since 4.9.0
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { STORAGE_KEYS } from '../constants/storageKeys';
import { resolveAccentHex } from '../constants/accents';
import { createPresetProfile, DEFAULT_PROFILE_ID } from './defaults';
import { normalizeProfile } from './schema';
import { migrateProfilesState } from './migrate';
import { reduceRoutinesForSw } from './routines';
import { mirrorState, writeMirror } from '../utilities/mirrorStorage';
import { sendToServiceWorker } from '../utilities/chrome';

const STORE_KEY = STORAGE_KEYS.PROFILES;
const ACTIVE_ID_KEY = STORAGE_KEYS.PROFILE_ACTIVE_ID;
const QUIET_KEY = STORAGE_KEYS.PROFILE_ACTIVE_QUIET;
const SCHEDULES_KEY = STORAGE_KEYS.PROFILE_SCHEDULES;
const META_KEY = STORAGE_KEYS.PROFILE_ACTIVE_META;

/** Mirror the active id to chrome.storage.local so bg.js can read it. */
function _syncActiveId(activeId, write = writeMirror) {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      write({ [ACTIVE_ID_KEY]: activeId });
    }
  } catch {
    /* unavailable in tests / web build */
  }
}

/**
 * Mirror the active profile's quiet flag to chrome.storage.local so bg.js can
 * suppress notifications while quiet is active. Called on rehydration so a
 * fresh browser load (where the SW has not seen a manual switch) still learns
 * the quiet state.
 */
function _syncActiveQuiet(profiles, activeId, write = writeMirror) {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const active = profiles?.find((p) => p.id === activeId);
      write({ [QUIET_KEY]: active?.quiet === true });
    }
  } catch {
    /* unavailable in tests / web build */
  }
}

/** Put a profile's block list in force and tell the worker. */
function _syncActiveBlocking(profiles, activeId) {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const blocking = profiles?.find((p) => p.id === activeId)?.blocking;
      writeMirror({
        [STORAGE_KEYS.PROFILE_ACTIVE_BLOCKING]: {
          id: activeId,
          sites: blocking?.sites ?? [],
          mode: blocking?.mode ?? 'while-active',
        },
      });
      sendToServiceWorker({ type: 'PROFILE_ACTIVATED', id: activeId });
    }
  } catch {
    /* unavailable in tests / web build */
  }
}

/**
 * The worker switches profiles with no tab open (a schedule, a routine, the AI
 * tool), so on load its choice wins over the one this page saved. Then mirror
 * what every new tab repeats.
 */
async function _catchUpThenMirror(savedId) {
  await null; // this starts while the store is still being made
  let stored;
  try {
    stored = (await globalThis.chrome?.storage?.local?.get(ACTIVE_ID_KEY))?.[ACTIVE_ID_KEY];
  } catch {
    /* unreadable: keep this page's */
  }
  const { profiles, activeId } = useProfilesStore.getState();
  // Not if the person switched while this was reading.
  if (activeId === savedId && stored !== savedId && profiles.some((p) => p.id === stored)) {
    useProfilesStore.adopting = true;
    useProfilesStore.setState({ activeId: stored });
    useProfilesStore.adopting = false;
  }
  const now = useProfilesStore.getState();
  _syncActiveId(now.activeId, mirrorState);
  _syncActiveQuiet(now.profiles, now.activeId, mirrorState);
  _syncActiveMeta(now.profiles, now.activeId, mirrorState);
}

/**
 * Mirror the active profile's identity to chrome.storage.local so the notch
 * content script can show the profile dot and name. `accent` is the profile
 * colour resolved to its dark-mode hex (the notch island is always dark).
 * Written alongside `_syncActiveId` so the two mirrors never drift.
 */
function _syncActiveMeta(profiles, activeId, write = writeMirror) {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const active = profiles?.find((p) => p.id === activeId);
      write({
        [META_KEY]: {
          id: activeId,
          name: active?.name ?? '',
          accent: resolveAccentHex(active?.color, true),
          isDefault: active?.isDefault === true,
        },
      });
    }
  } catch {
    /* unavailable in tests / web build */
  }
}

/**
 * Mirror a minimal profile slice to chrome.storage.local so the service worker
 * (P3-02c) can evaluate schedules and apply blocking without reading the full
 * persisted profile store. Only the fields the SW needs are written: id, order,
 * name, color, isDefault, schedule, blocking, quiet, strict and a reduced
 * `routines` list (the enabled schedule-triggered routines whose actions the SW
 * can fire). `color` and `isDefault` let the SW mirror the active profile's
 * notch identity (`_syncActiveMeta` shape) after a schedule or routine switch.
 * Called on rehydration and after every profile mutation so the mirror always
 * reflects the post-mutation state.
 *
 * @param {import('./schema').ProfileDef[]} profiles The full, normalized list.
 * @since 4.11.0
 */
function _syncProfileSchedules(profiles, write = writeMirror) {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const slice = (profiles ?? []).map((p) => ({
        id: p.id,
        order: p.order,
        name: p.name,
        color: p.color,
        isDefault: p.isDefault === true,
        schedule: p.schedule,
        blocking: p.blocking,
        quiet: p.quiet,
        strict: p.strict,
        allowAiSwitch: p.allowAiSwitch,
        routines: reduceRoutinesForSw(p.routines),
      }));
      write({ [SCHEDULES_KEY]: slice });
    }
  } catch {
    /* unavailable in tests / web build */
  }
}

/** True for a plain object (not an array or null). */
function isPlainObject(value) {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

/** Recursively merge `patch` over `base` for plain objects. */
function deepMerge(base, patch) {
  if (!isPlainObject(base) || !isPlainObject(patch)) return patch;
  const out = { ...base };
  for (const key of Object.keys(patch)) {
    const patchValue = patch[key];
    out[key] =
      isPlainObject(patchValue) && isPlainObject(base[key])
        ? deepMerge(base[key], patchValue)
        : patchValue;
  }
  return out;
}

/** Generate a fresh, collision-free profile id. */
function freshId(existingIds) {
  let id;
  do {
    id = `prof_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  } while (existingIds.includes(id));
  return id;
}

/** Seed initial state from the persisted key (synchronous, pre-rehydration). */
function seedInitialState() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (stored?.state) return migrateProfilesState(stored.state);
  } catch {
    /* malformed storage: fall through to a fresh Default */
  }
  return migrateProfilesState(null);
}

const initialState = seedInitialState();

export const useProfilesStore = create(
  persist(
    (set, get) => ({
      // ── State ──────────────────────────────────────────────────────────
      profiles: initialState.profiles,
      activeId: initialState.activeId,

      // ── Actions ────────────────────────────────────────────────────────

      /** Replace the entire profile list (used by sync/import). */
      setProfiles: (profiles) => {
        set(migrateProfilesState({ profiles, activeId: get().activeId }));
        _syncProfileSchedules(get().profiles);
      },

      /** Add a profile from a preset key (string) or a raw def (object). */
      addProfile: (source) => {
        const profile =
          typeof source === 'string' ? createPresetProfile(source) : normalizeProfile(source);
        if (!profile) return;
        // Generate the id OUTSIDE the updater: `freshId` is non-deterministic
        // and must not run inside a possibly-re-invoked updater.
        const existingIds = get().profiles.map((p) => p.id);
        const id = existingIds.includes(profile.id) ? freshId(existingIds) : profile.id;
        const added = id === profile.id ? profile : { ...profile, id };
        set((state) => ({ profiles: [...state.profiles, added] }));
        _syncProfileSchedules(get().profiles);
      },

      /** Patch a profile by id; invalid data in the patch is normalized away. */
      updateProfile: (id, patch) => {
        if (!isPlainObject(patch)) return;
        const updatedAt = Date.now();
        set((state) => {
          const existing = state.profiles.find((p) => p.id === id);
          if (!existing) return state;
          const normalized = normalizeProfile({ ...deepMerge(existing, patch), id });
          if (!normalized) return state;
          return {
            profiles: state.profiles.map((p) =>
              p.id === id ? { ...normalized, updatedAt } : p,
            ),
          };
        });
        // The worker must hear about Quiet on the profile in use right away.
        if (id === get().activeId) _syncActiveQuiet(get().profiles, id);
        _syncProfileSchedules(get().profiles);
      },

      /**
       * Replace a profile's widget layout overrides (P2-04, the arrange-mode
       * write path). Unlike `updateProfile`, which deep-merges, this REPLACES
       * `widgets.layouts` wholesale so a stale override left behind by a removed
       * widget or an old breakpoint is dropped. The Default profile is never
       * touched: its layout is the global "All profiles" layout.
       */
      setProfileLayout: (id, layouts) => {
        if (id === DEFAULT_PROFILE_ID) return;
        if (!isPlainObject(layouts)) return;
        const updatedAt = Date.now();
        set((state) => {
          const existing = state.profiles.find((p) => p.id === id);
          if (!existing) return state;
          const normalized = normalizeProfile({
            ...existing,
            widgets: { ...existing.widgets, layouts },
          });
          if (!normalized) return state;
          return {
            profiles: state.profiles.map((p) =>
              p.id === id ? { ...normalized, updatedAt } : p,
            ),
          };
        });
        _syncProfileSchedules(get().profiles);
      },

      /**
       * Copy a profile layout to every non-Default profile (P2-04 "Apply to all
       * profiles"). Replaces each profile's `widgets.layouts` wholesale; the
       * Default profile keeps its global layout untouched.
       */
      applyLayoutToAllProfiles: (layouts) => {
        if (!isPlainObject(layouts)) return;
        const updatedAt = Date.now();
        set((state) => ({
          profiles: state.profiles.map((p) => {
            if (p.isDefault) return p;
            const normalized = normalizeProfile({
              ...p,
              widgets: { ...p.widgets, layouts },
            });
            return normalized ? { ...normalized, updatedAt } : p;
          }),
        }));
        _syncProfileSchedules(get().profiles);
      },

      /** Delete a profile; falls back to Default when the active one is deleted. */
      deleteProfile: (id) => {
        if (id === DEFAULT_PROFILE_ID) return; // the built-in Default is never removed
        const wasActive = get().activeId === id;
        // Strict mode: the profile in use cannot be left, and deleting it would.
        if (wasActive && get().profiles.find((p) => p.id === id)?.strict?.enabled) return;
        set((state) => ({
          profiles: state.profiles.filter((p) => p.id !== id),
          activeId: wasActive ? DEFAULT_PROFILE_ID : state.activeId,
        }));
        if (wasActive) {
          _syncActiveId(DEFAULT_PROFILE_ID);
          _syncActiveMeta(get().profiles, DEFAULT_PROFILE_ID);
          _syncActiveQuiet(get().profiles, DEFAULT_PROFILE_ID);
          // The worker goes on blocking the deleted profile's sites until told.
          _syncActiveBlocking(get().profiles, DEFAULT_PROFILE_ID);
        }
        _syncProfileSchedules(get().profiles);
      },

      /** Set the active profile id. */
      setActiveId: (id) => {
        set({ activeId: id });
        _syncActiveId(id);
        _syncActiveMeta(get().profiles, id);
      },

      /** Reset to a single Default profile. */
      reset: () => {
        const fresh = migrateProfilesState(null);
        set(fresh);
        _syncActiveId(fresh.activeId);
        _syncActiveMeta(get().profiles, fresh.activeId);
        _syncProfileSchedules(get().profiles);
      },
    }),
    {
      name: STORE_KEY,
      version: 1,
      partialize: (state) => ({ profiles: state.profiles, activeId: state.activeId }),
      migrate: (persistedState) => migrateProfilesState(persistedState),
      onRehydrateStorage: () => (state) => {
        if (state) {
          // Every new tab repeats these, mostly unchanged.
          _syncProfileSchedules(state.profiles, mirrorState);
          _catchUpThenMirror(state.activeId ?? DEFAULT_PROFILE_ID);
        }
      },
    },
  ),
);

// ─── SW → UI receive path ────────────────────────────────────────────────────

/** True once `initProfileActiveReceiver` has registered its listener. */
let _activeReceiverInitialized = false;

/**
 * Adopt an active id written directly to `um_profile_active` by the service
 * worker (P3-02c) when a schedule fires. Uses `setState` (not `setActiveId`) so
 * the change does not echo a mirror write back to storage, which would loop.
 *
 * @param {string} id The active id to adopt.
 * @since 4.11.0
 */
export function receiveActiveId(id) {
  if (typeof id !== 'string' || !id) return;
  if (id === useProfilesStore.getState().activeId) return;
  useProfilesStore.setState({ activeId: id });
}

/**
 * Register a `chrome.storage.onChanged` listener that adopts schedule-driven
 * active-id writes into the store. Idempotent and guarded for non-extension
 * (tests / web build) environments. Called once at module load.
 *
 * @since 4.11.0
 */
export function initProfileActiveReceiver() {
  if (_activeReceiverInitialized) return;
  if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return;
  _activeReceiverInitialized = true;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area && area !== 'local') return;
    const change = changes?.[ACTIVE_ID_KEY];
    if (!change) return;
    receiveActiveId(change.newValue);
  });
}

initProfileActiveReceiver();
