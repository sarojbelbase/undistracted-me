/**
 * Global app settings store.
 *
 * Single source of truth for every user-facing setting. Zustand's `persist`
 * middleware automatically serialises the state to `localStorage` under the
 * key `undistracted_settings`, so all components always see the same value -
 * no prop-drilling required.
 *
 * First-time migration: if the new key is absent the initial-state function
 * reads from the legacy per-key localStorage entries so existing user
 * preferences are preserved automatically.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { applyTheme, setStyleColors } from "../theme";
import { cleanLook, styleOf } from "../theme/look";
import { STORAGE_KEYS } from "../constants/storageKeys";
import { track, TELEMETRY_EVENTS } from "../utilities/telemetry";
import {
  APP_SETTINGS_DEFAULTS,
  DEFAULT_NOTIFICATION_TYPES,
  cleanMailUnread,
} from "../constants/defaults";
import { DEFAULT_BEHAVIOR, MODULE_IDS } from "../constants/notch";
import { mirrorState, writeMirror } from "../utilities/mirrorStorage";
import { focusBgFromOldKeys } from "../utilities/wallpaper";

/** Sync notification config to chrome.storage.local so bg.js can read it. */
function _syncNotifications(enabled, types, write = writeMirror) {
  try {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      write({ notif_enabled: enabled, notif_types: types });
    }
  } catch {
    /* unavailable in tests / web build */
  }
}

/** Mirror notch config to chrome.storage.local so the content script can read it. */
function _syncNotch(state, write = writeMirror) {
  try {
    if (typeof chrome !== "undefined" && chrome.storage?.local) {
      write({
        notch_settings: {
          enabled: state.enabled,
          position: state.position,
          modules: state.modules,
          options: state.options,
          behavior: state.behavior,
        },
      });
    }
  } catch {
    /* unavailable in tests / web build */
  }
}

export const STORE_KEY = STORAGE_KEYS.SETTINGS;

/**
 * Seed initial state. Reads from the Zustand persist key first so accents
 * and mode are correct on the very first render: before async rehydration.
 * Falls back to legacy per-key entries for first-time migration.
 */
const fromLegacy = () => {
  const D = APP_SETTINGS_DEFAULTS;
  try {
    const raw = JSON.parse(
      localStorage.getItem(STORAGE_KEYS.SETTINGS) || "null",
    );
    // Names of widget styles and backgrounds that are gone are put right here.
    const stored = raw?.state ? { state: cleanLook(raw.state) } : null;
    if (stored)
      return {
        accent: stored.state.accent ?? D.accent,
        mode: stored.state.mode ?? D.mode,
        defaultView: stored.state.defaultView ?? D.defaultView,
        dateFormat: stored.state.dateFormat ?? D.dateFormat,
        lookAwayEnabled: stored.state.lookAwayEnabled ?? D.lookAwayEnabled,
        lookAwayInterval: (() => {
          const v = stored.state.lookAwayInterval ?? D.lookAwayInterval;
          // v3.0 shipped a bad 1-minute "screen-timeout" default. Treat any
          // persisted 1 as that bad default and restore the 20-minute cadence.
          return v === 1 ? D.lookAwayInterval : v;
        })(),
        focusBg: focusBgFromOldKeys(stored.state),
        canvasBg: (() => {
          const cb = stored.state.canvasBg ?? D.canvasBg;
          const type = cb?.type;
          // Solid + Motion (orb) are the built-in canvas modes.
          if (type === "solid" || type === "orb") {
            return type === "orb" && cb.orbId && cb.orbId !== "accent"
              ? { ...cb, orbId: "accent" }
              : cb;
          }
          // Photo + custom-URL backgrounds were re-added: preserve them when
          // they carry a usable url. Legacy 'curated' (and any photo/custom
          // without a url) fall back to solid.
          if (type === "default") return cb;
          if (type === "custom" && cb.url) {
            return { type: "custom", url: cb.url };
          }
          if (type === "photo" && cb.url) {
            return {
              type: "photo",
              url: cb.url,
              photoId: cb.photoId ?? null,
              color: cb.color ?? null,
              ...(cb.thumb ? { thumb: cb.thumb } : {}),
            };
          }
          return { type: "solid", orbId: null };
        })(),
        cardStyle: stored.state.cardStyle ?? D.cardStyle,
        palette: stored.state.palette ?? D.palette,
        retroAccent: stored.state.retroAccent ?? D.retroAccent,
        widgetDim: stored.state.widgetDim ?? D.widgetDim,
        modePrefs: stored.state.modePrefs ?? D.modePrefs,
        notificationsEnabled:
          stored.state.notificationsEnabled ?? D.notificationsEnabled,
        notificationTypes:
          stored.state.notificationTypes ?? DEFAULT_NOTIFICATION_TYPES,
        quickTourSeenVersion:
          stored.state.quickTourSeenVersion ?? D.quickTourSeenVersion,
        whatsNewSeenVersion:
          stored.state.whatsNewSeenVersion ?? D.whatsNewSeenVersion,
        strictBlocking: stored.state.strictBlocking ?? D.strictBlocking,
      };
  } catch {
    /* ignore */
  }
  // Legacy single-key fallback
  return {
    accent: localStorage.getItem(STORAGE_KEYS._LEGACY.ACCENT) || D.accent,
    mode: localStorage.getItem(STORAGE_KEYS._LEGACY.MODE) || D.mode,
    defaultView:
      localStorage.getItem(STORAGE_KEYS._LEGACY.DEFAULT_VIEW) || D.defaultView,
    dateFormat:
      localStorage.getItem(STORAGE_KEYS._LEGACY.DATE_FORMAT) || D.dateFormat,
    lookAwayEnabled: D.lookAwayEnabled,
    lookAwayInterval: D.lookAwayInterval,
    canvasBg: D.canvasBg,
    focusBg: focusBgFromOldKeys(null),
    cardStyle: D.cardStyle,
    palette: D.palette,
    retroAccent: D.retroAccent,
    widgetDim: D.widgetDim,
    modePrefs: D.modePrefs,
    notificationsEnabled: D.notificationsEnabled,
    notificationTypes: DEFAULT_NOTIFICATION_TYPES,
    quickTourSeenVersion: D.quickTourSeenVersion,
    whatsNewSeenVersion: D.whatsNewSeenVersion,
    strictBlocking: D.strictBlocking,
  };
};

/** Returns 'light' or 'dark' modePrefs key based on the current mode value. */
const resolvedModeKey = (mode) =>
  mode === "dark" || mode === "auto" ? "dark" : "light";

export const useSettingsStore = create(
  persist(
    (set, get) => ({
      // ── State (seeded from legacy keys on first load) ──────────────────
      ...fromLegacy(),

      // ── Onboarding ────────────────────────────────────────────────────────
      layoutArrange: APP_SETTINGS_DEFAULTS.layoutArrange,
      clockFormat: APP_SETTINGS_DEFAULTS.clockFormat,
      focusSearchBar: APP_SETTINGS_DEFAULTS.focusSearchBar,
      focusTasks: APP_SETTINGS_DEFAULTS.focusTasks,
      focusSearchTopSites: APP_SETTINGS_DEFAULTS.focusSearchTopSites,
      focusSearchWeb: APP_SETTINGS_DEFAULTS.focusSearchWeb,
      focusSites: APP_SETTINGS_DEFAULTS.focusSites,
      searchHistory: APP_SETTINGS_DEFAULTS.searchHistory,
      focusHeap: APP_SETTINGS_DEFAULTS.focusHeap,

      focusPanels: APP_SETTINGS_DEFAULTS.focusPanels,

      notchEnabled: APP_SETTINGS_DEFAULTS.notchEnabled,
      notchPosition: APP_SETTINGS_DEFAULTS.notchPosition,
      notchModules: APP_SETTINGS_DEFAULTS.notchModules,
      notchOptions: APP_SETTINGS_DEFAULTS.notchOptions,
      notchBehavior: { ...APP_SETTINGS_DEFAULTS.notchBehavior },

      // ── Helpers ────────────────────────────────────────────────────────

      // ── Actions ────────────────────────────────────────────────────────

      /**
       * Call once the user finishes or dismisses the quick tour.
       * Pass the current app version string, e.g. '4.0.0'.
       */
      markQuickTourSeen: (version) => set({ quickTourSeenVersion: version }),

      /** Re-show the quick tour on next mount by resetting the seen version. */
      resetQuickTourSeen: () => set({ quickTourSeenVersion: null }),

      /** Mark the current "What's new" note as seen (persisted). */
      markWhatsNewSeen: (version) => set({ whatsNewSeenVersion: version }),

      /** Re-show the "What's new" note on next mount. */
      resetWhatsNewSeen: () => set({ whatsNewSeenVersion: null }),

      /** Clock time format shown in Focus Mode: '24h' | '12h' */
      setClockFormat: (clockFormat) => set({ clockFormat }),

      /** Toggle search bar visibility in Focus Mode */
      setFocusSearchBar: (focusSearchBar) => set({ focusSearchBar }),

      /** Toggle tasks panel visibility in Focus Mode */
      setFocusTasks: (focusTasks) => set({ focusTasks }),

      /** Show browser top sites in empty-state search dropdown */
      setFocusSearchTopSites: (v) => set({ focusSearchTopSites: v }),

      /** Include web autocomplete suggestions in results */
      setFocusSearchWeb: (v) => set({ focusSearchWeb: v }),

      /** Show bookmarks and top sites as tiles under the Focus Mode search bar. */
      setFocusSites: (focusSites) => set({ focusSites }),

      /** Include browser history in search (the caller asks for the permission). */
      setSearchHistory: (searchHistory) => set({ searchHistory }),

      /** Show heap memory in the Focus Mode top bar. */
      setFocusHeap: (focusHeap) => set({ focusHeap }),

      /** Behind Focus Mode: { type: 'same' } or a background of its own (utilities/wallpaper.js). */
      setFocusBg: (focusBg) => set({ focusBg }),

      /** Toggle a single Focus Mode panel on/off by key */
      setFocusPanelEnabled: (key, enabled) =>
        set((s) => ({ focusPanels: { ...s.focusPanels, [key]: enabled } })),

      setAccent: (accent) => {
        if (accent !== get().accent) track(TELEMETRY_EVENTS.ACCENT_CHANGED, { accent });
        set({ accent });
        applyTheme(accent, get().mode, get().cardStyle);
      },

      setMode: (mode) => {
        const accent = get().accent;
        // cardStyle is a global preference: never overwritten by mode changes
        const cardStyle = get().cardStyle;
        if (mode !== get().mode) track(TELEMETRY_EVENTS.MODE_CHANGED, { mode });
        set({ mode });
        // Mirror to legacy key: Playwright tests assert localStorage.getItem('app_mode').
        try {
          localStorage.setItem(STORAGE_KEYS._LEGACY.MODE, mode);
        } catch {
          /* storage unavailable */
        }
        // For 'auto', theme will be applied by useAutoTheme hook after mount.
        if (mode !== "auto") applyTheme(accent, mode, cardStyle);
      },

      setDefaultView: (defaultView) => set({ defaultView }),

      /** Date calendar format shown in Focus Mode: 'gregorian' | 'bikramSambat' */
      setDateFormat: (dateFormat) => set({ dateFormat }),

      /** LookAway eye-break reminders */
      setLookAwayEnabled: (lookAwayEnabled) => {
        set({ lookAwayEnabled });
      },
      setLookAwayInterval: (lookAwayInterval) => set({ lookAwayInterval }),

      /** Master switch for all extension browser notifications. */
      setNotificationsEnabled: (enabled) => {
        set({ notificationsEnabled: enabled });
        _syncNotifications(enabled, get().notificationTypes);
      },

      /** Toggle a single notification type on/off by id. */
      setNotificationType: (type, enabled) => {
        const types = { ...get().notificationTypes, [type]: enabled };
        set({ notificationTypes: types });
        _syncNotifications(get().notificationsEnabled, types);
      },

      /**
       * Canvas background.
       *   - { type: 'solid', orbId? }           : accent mesh gradient
       *   - { type: 'orb', orbId? }             : animated orb
       *   - { type: 'default' }                 : the bundled photo
       *   - { type: 'photo', url, photoId?, thumb? }: a photo from the list
       *   - { type: 'custom', url }             : custom image URL
       */
      setCanvasBg: (canvasBg) => {
        set({ canvasBg });
        track(TELEMETRY_EVENTS.BACKGROUND_CHANGED, { type: canvasBg?.type });
      },

      /** Widget style: 'paper' | 'glass' | 'retro' | 'solid'. An old name still works. */
      setCardStyle: (id) => {
        const cardStyle = styleOf(id);
        const key = resolvedModeKey(get().mode);
        const modePrefs = {
          ...get().modePrefs,
          [key]: { ...get().modePrefs?.[key], cardStyle },
        };
        set({ cardStyle, modePrefs });
        applyTheme(get().accent, get().mode, cardStyle);
      },

      /** The colors of the Solid style: an id from theme/palettes.js. */
      setPalette: (palette) => set({ palette }),

      /** What is picked or switched on in the Retro style: an id from theme/retro.js. */
      setRetroAccent: (retroAccent) => set({ retroAccent }),

      /** Dim widget cards until hovered so they blend into the background. */
      setWidgetDim: (widgetDim) => set({ widgetDim }),

      /** Widget placement after a move: 'free' | 'compact'. */
      setLayoutArrange: (layoutArrange) =>
        set({ layoutArrange: layoutArrange === "compact" ? "compact" : "free" }),

      /** Whether the Notch (top-sites dock) is shown on websites. */
      setNotchEnabled: (notchEnabled) => {
        set({ notchEnabled });
        _syncNotch({
          enabled: notchEnabled,
          position: get().notchPosition,
          modules: get().notchModules,
          options: get().notchOptions,
          behavior: get().notchBehavior,
        });
      },

      /** Edge the Notch sits on: 'top' | 'bottom' | 'left' | 'right'. */
      setNotchPosition: (notchPosition) => {
        set({ notchPosition });
        _syncNotch({
          enabled: get().notchEnabled,
          position: notchPosition,
          modules: get().notchModules,
          options: get().notchOptions,
          behavior: get().notchBehavior,
        });
      },

      /** Ordered list of enabled Notch module ids. */
      setNotchModules: (notchModules) => {
        set({ notchModules });
        _syncNotch({
          enabled: get().notchEnabled,
          position: get().notchPosition,
          modules: notchModules,
          options: get().notchOptions,
          behavior: get().notchBehavior,
        });
      },

      /** Merge a per-module options patch into the Notch options map. */
      setNotchOptions: (id, patch) => {
        set({
          notchOptions: {
            ...get().notchOptions,
            [id]: { ...get().notchOptions?.[id], ...patch },
          },
        });
        _syncNotch({
          enabled: get().notchEnabled,
          position: get().notchPosition,
          modules: get().notchModules,
          options: get().notchOptions,
          behavior: get().notchBehavior,
        });
      },

      /** Merge a behavior patch (trigger, alerts, density). */
      setNotchBehavior: (patch) => {
        set({ notchBehavior: { ...get().notchBehavior, ...patch } });
        _syncNotch({
          enabled: get().notchEnabled,
          position: get().notchPosition,
          modules: get().notchModules,
          options: get().notchOptions,
          behavior: get().notchBehavior,
        });
      },

      /** Reset modules, options and behaviour to defaults in one atomic write. */
      resetNotchLayout: () => {
        set({
          notchModules: [...APP_SETTINGS_DEFAULTS.notchModules],
          notchOptions: {},
          notchBehavior: { ...DEFAULT_BEHAVIOR },
        });
        _syncNotch({
          enabled: get().notchEnabled,
          position: get().notchPosition,
          modules: get().notchModules,
          options: get().notchOptions,
          behavior: get().notchBehavior,
        });
      },

      /** Strict blocking: when on, blocked sites cannot be unblocked from the UI. */
      setStrictBlocking: (strictBlocking) => set({ strictBlocking }),

      /** Unread mail count of this profile: 'off' | 'inbox' | 'all'. Turn it on through useMailStore. */
      mailUnread: APP_SETTINGS_DEFAULTS.mailUnread,
      setMailUnread: (value) => set({ mailUnread: cleanMailUnread(value) }),
    }),
    {
      name: STORE_KEY,
      version: 6,
      // Migrate older persisted states to the current schema, idempotently on
      // top of the v1 lookaway fix: (v1) restore the bad 1-minute lookaway
      // interval back to 20 minutes, then (v2) fill the notch options and
      // behavior, drop unknown module ids and append the three self-hiding
      // modules (alerts, media, budget) to an existing 5.2.0 order, (v3) drop the
      // removed `liveInTab` and `edgeLight` behaviour toggles, (v4) map the removed
      // "adapt" card style (global and per-mode) back to the default style,
      // (v5) drop the sync flags and the profile-only `quiet` flag, (v6) Comic is
      // Retro and a Theme background is the Solid style (theme/look.js).
      migrate: (persistedState, version) => {
        if (!persistedState) return persistedState;

        // Each block runs only for states older than its version. Re-running
        // an older block would resurrect user choices: absence from
        // `notchModules` is how the settings tab records a disabled module.
        const fromVersion = typeof version === 'number' ? version : 0;

        let state = persistedState;
        // v5: sync is gone from settings and profiles no longer carry `quiet`.
        if (fromVersion < 5) {
          const { syncEnabled: _se, syncNotes: _sn, syncPocket: _sp, quiet: _q, ...kept } = state;
          state = kept;
        }
        // v1: a persisted 1-minute interval is the bad v3.0 default, not a
        // real user choice.
        if (fromVersion < 1 && state.lookAwayInterval === 1) {
          state = {
            ...state,
            lookAwayInterval: APP_SETTINGS_DEFAULTS.lookAwayInterval,
          };
        }

        // v2: notch 5.3.0 schema.
        const notchOptions = state.notchOptions ?? {};
        const { liveInTab: _live, edgeLight: _edge, ...keptBehavior } = state.notchBehavior ?? {};
        const notchBehavior = { ...DEFAULT_BEHAVIOR, ...keptBehavior };
        const prevModules = Array.isArray(state.notchModules)
          ? state.notchModules
          : [];
        const modules = prevModules.filter((id) => MODULE_IDS.includes(id));
        if (fromVersion < 2) {
          const seen = new Set(modules);
          for (const id of ["alerts", "media", "budget"]) {
            if (!seen.has(id)) modules.push(id);
          }
        }

        return {
          ...cleanLook(state),
          notchOptions,
          notchBehavior,
          notchModules: modules,
        };
      },
      // Sync writes what another browser stored, which may be an older one, and the
      // version stays ours, so `migrate` does not run for it.
      merge: (persisted, current) => ({ ...current, ...cleanLook(persisted) }),
      // There is no `partialize` on this store, so the new notch fields persist
      // automatically inside `undistracted_settings`.
      // Re-apply theme CSS vars after Zustand rehydrates from localStorage.
      // Zustand passes the state from before rehydration to this outer call;
      // zustand writes the key back only when a migration ran.
      onRehydrateStorage: () => (state) => {
        if (state) {
          setStyleColors(state);
          applyTheme(
            state.accent || APP_SETTINGS_DEFAULTS.accent,
            state.mode || APP_SETTINGS_DEFAULTS.mode,
            state.cardStyle || APP_SETTINGS_DEFAULTS.cardStyle,
          );
          _syncNotifications(state.notificationsEnabled, state.notificationTypes, mirrorState);
          _syncNotch({
            enabled: state.notchEnabled,
            position: state.notchPosition,
            modules: state.notchModules,
            options: state.notchOptions ?? APP_SETTINGS_DEFAULTS.notchOptions,
            behavior: state.notchBehavior ?? APP_SETTINGS_DEFAULTS.notchBehavior,
          }, mirrorState); // every new tab repeats it, mostly unchanged
        }
      },
    },
  ),
);

// Solid and Retro bring colors of their own, whoever changes them: Settings, a
// profile switch or sync.
useSettingsStore.subscribe((state, prev) => {
  if (state.palette === prev.palette && state.retroAccent === prev.retroAccent) return;
  setStyleColors(state);
  if (state.cardStyle === "solid" || state.cardStyle === "retro") {
    applyTheme(state.accent, state.mode, state.cardStyle);
  }
});

// Another device or an old backup may hold a mail setting we do not know.
const checkMailUnread = ({ mailUnread }) => {
  const known = cleanMailUnread(mailUnread);
  if (known !== mailUnread) useSettingsStore.setState({ mailUnread: known });
};
checkMailUnread(useSettingsStore.getState());
useSettingsStore.subscribe(checkMailUnread);
