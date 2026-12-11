/**
 * Widget instances store.
 *
 * Single source of truth for:
 *   - `instances`      : the list of active widget slots (id + type)
 *   - `widgetSettings` : per-instance settings map { [widgetId]: { ...settings } }
 *
 * Widget settings were previously written directly to localStorage under
 * `widgetSettings_${id}`. This store migrates those keys on first hydration
 * so existing data is preserved transparently.
 *
 * Playwright tests seed `widgetSettings_clock` etc. in localStorage before
 * page load. The `merge` function in the persist config reads those entries
 * so tests continue to work without any changes.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { STORAGE_KEYS } from '../constants/storageKeys';
import syncEngine from '../utilities/syncEngineFacade';
import { trackWidgetEvent } from '../utilities/telemetry';
import { useSettingsStore } from './useSettingsStore';

const STORE_KEY = STORAGE_KEYS.WIDGET_INSTANCES;

const mkId = (type) =>
  `${type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

/**
 * Scan localStorage for any `widgetSettings_*` keys and collect them into
 * { [widgetId]: parsedValue }. Used for initial hydration and migration.
 */
const collectLegacyWidgetSettings = () => {
  const result = {};
  try {
    const prefix = 'widgetSettings_';
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const widgetId = key.slice(prefix.length);
      try { result[widgetId] = JSON.parse(localStorage.getItem(key)); }
      catch { /* skip malformed entries */ }
    }
  } catch { /* storage unavailable */ }
  return result;
};

/** Read persisted instances synchronously: no WIDGET_REGISTRY needed. */
const readStoredInstances = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE_KEY));
    const stored = parsed?.state?.instances;
    return Array.isArray(stored) && stored.length > 0 ? stored : [];
  } catch {
    return [];
  }
};

export const useWidgetInstancesStore = create(
  persist(
    (set, get) => ({
      instances: readStoredInstances(),

      // ── Per-widget settings ────────────────────────────────────────────────
      // Shape: { [widgetId]: { ...settingValues } }
      // Migration from legacy `widgetSettings_*` localStorage keys happens in
      // the `merge` function below so existing user data is never lost.
      widgetSettings: collectLegacyWidgetSettings(),

      /**
       * Update a single setting key for a widget.
       * Also writes to the legacy localStorage key so Playwright tests that
       * read `widgetSettings_*` directly continue to work.
       */
      updateWidgetSetting: (widgetId, key, value) => {
        const current = get().widgetSettings[widgetId] ?? {};
        const updated = { ...current, [key]: value };
        set({
          widgetSettings: {
            ...get().widgetSettings,
            [widgetId]: updated,
          },
        });
        // Mirror to legacy key: keeps Playwright tests and any external
        // readers in sync with the Zustand store. Done *outside* the updater so
        // the store action stays pure (updaters may be re-invoked).
        try {
          localStorage.setItem(
            STORAGE_KEYS.widgetSettings(widgetId),
            JSON.stringify(updated),
          );
        } catch { /* storage unavailable */ }
      },

      addInstance: (type, opts) => {
        const source = opts?.source === 'tour' ? 'tour' : 'user';
        // Generate the id OUTSIDE the updater: mkId() is non-deterministic
        // (Date.now + random), and a pure updater must not generate ids (it may
        // be re-invoked, producing a different id on each invocation).
        const firstOccupied = get().instances.some((i) => i.id === type);
        const id = firstOccupied ? mkId(type) : type;
        set((state) => ({ instances: [...state.instances, { id, type }] }));
        trackWidgetEvent('added', type, { source });
        // Return the new instance id so callers (e.g. the catalog's "This
        // profile" scoping) can act on the freshly added instance.
        return id;
      },

      /**
       * Clone an existing instance: same type, fresh id, empty settings (the
       * duplicate starts from defaults: see inline comment). No-op if the
       * source id is unknown.
       */
      duplicateInstance: (sourceId) => {
        const src = get().instances.find((i) => i.id === sourceId);
        if (!src) return;
        const id = mkId(src.type);
        // The duplicate starts empty (fresh defaults): no settings are copied
        // from the source, so it lands in the same "first-run" state as a
        // newly added widget. `useWidgetSettings` falls back to defaults when
        // no entry exists for the new id.
        set((state) => ({ instances: [...state.instances, { id, type: src.type }] }));
        trackWidgetEvent('duplicated', src.type, { source: 'user' });
      },

      removeInstance: (id, opts) => {
        const source = opts?.source === 'tour' ? 'tour' : 'user';
        const target = get().instances.find((i) => i.id === id);
        set((state) => ({
          instances: state.instances.filter((i) => i.id !== id),
        }));
        if (target) trackWidgetEvent('removed', target.type, { source });
      },

      /**
       * Put a removed instance back at its old position in the list (the Undo
       * for "remove in arrange mode"). Its settings were never deleted, so it
       * returns exactly as it was. No-op when that id is already present.
       */
      restoreInstance: (instance, index) => {
        if (!instance?.id || get().instances.some((i) => i.id === instance.id)) return;
        set((state) => {
          const at = Number.isInteger(index)
            ? Math.min(Math.max(index, 0), state.instances.length)
            : state.instances.length;
          const next = [...state.instances];
          next.splice(at, 0, { id: instance.id, type: instance.type });
          return { instances: next };
        });
      },

      /** Restore a full snapshot (used by settings import). */
      restoreInstances: (list) => set({ instances: list }),
    }),
    {
      name: STORE_KEY,
      partialize: (state) => ({
        instances: state.instances,
        widgetSettings: state.widgetSettings,
      }),
      // Custom merge: if the persisted snapshot is missing widgetSettings
      // (e.g. existing user on the old schema), scan localStorage for legacy
      // `widgetSettings_*` keys so no settings are lost on upgrade.
      merge: (persisted, current) => ({
        ...current,
        ...persisted,
        widgetSettings: {
          ...collectLegacyWidgetSettings(),
          ...persisted?.widgetSettings,
        },
      }),
      // Schedule sync push after rehydration (debounced, no-op if sync disabled)
      onRehydrateStorage: () => () => {
        syncEngine.schedulePush(STORAGE_KEYS.WIDGET_INSTANCES);
      },
    },
  ),
);

// After hydration, subscribe to state changes and schedule sync pushes.
// Checks syncEnabled from settings store: only pushes if user has sync on.
let _wiHydrated = false;
useWidgetInstancesStore.persist.onFinishHydration(() => {
  _wiHydrated = true;
});
useWidgetInstancesStore.subscribe(() => {
  if (!_wiHydrated) return;
  if (useSettingsStore.getState().syncEnabled) {
    syncEngine.schedulePush(STORAGE_KEYS.WIDGET_INSTANCES);
  }
});

// Cross-tab sync: when another new-tab page adds, removes or reorders widgets,
// it writes the same `widget_instances` localStorage key, which fires a
// `storage` event here (never in the writing tab). Rehydrate so the grid
// reflects the change immediately instead of waiting for a full page reload.
try {
  window.addEventListener("storage", (e) => {
    if (e.key !== STORE_KEY) return;
    useWidgetInstancesStore.persist.rehydrate();
  });
} catch {
  /* non-window environment */
}
