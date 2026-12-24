import { useSettingsStore } from "../store/useSettingsStore";
import { deleteVaultKey } from "../flows/vault";
import { todayStr } from "../utilities";
import { isWorkspaceKey } from "../profiles/keys";
import { stopSync, whenIdle } from "../sync/engine";

/** Check whether a localStorage key belongs to the app. */
const APP_KEY_PREFIXES = [
  "undistracted_",
  "widget_",
  "countdown_",
  "fm_",
  "gcal_",
  "contacts_",
  "spotify_",
  "pomodoro_",
  "location_state",
  "auto_theme_coords",
  "blocked_sites",
  // User data that lives outside the settings/widget stores
  "birthdays_manual", // manual occasions
  "expense_data_", // expenses (excludes expense_migrated_ via EXPORT_EXCLUDED_PREFIXES)
  // Legacy keys
  "language",
  "app_accent",
  "app_mode",
  "defaultView",
  "focusDateFormat",
  "widget_enabled_ids",
];

const isAppKey = (key) => APP_KEY_PREFIXES.some((p) => key.startsWith(p));

/**
 * User data that goes in a backup but is not one of the app keys above, so
 * "Reset all settings" leaves it alone, and a backup without it replaces nothing.
 */
const BACKUP_ONLY_KEYS = new Set(["um_bookmarks", "um_routines"]);

/**
 * Keys that must NEVER be exported or imported via the settings backup.
 *
 * These are either secrets, regenerable caches, transient runtime state or -
 * now that notes sync through their own per-note files: note content and its
 * sync metadata. Keeping them out of the backup also means importing a backup
 * never clobbers the user's auth state or their separately-synced notes.
 */
const EXPORT_EXCLUDED = new Set([
  // ── Notes (synced through the sync engine, not part of the config backup) ──
  "widgetSettings_notes",

  // ── Profiles: the list and the switch state belong to this browser ──
  "undistracted_profiles",

  // ── Sync auth + metadata (device-local, rebuilt on reconnect/sync) ──
  "drive_sync_connected",
  "sync_timestamps",
  "sync_merge_meta",
  "sync_fingerprint",
  "sync_version",
  "sync_enabled",
  "sync_device_id",
  "um_sync_record",
  "um_sync_points",
  "um_sync_at",

  // ── Google Calendar / Contacts tokens + caches ──
  "gcal_access_token",
  "gcal_events_cache",
  "gcal_profile_cache",
  "gcal_disconnected",
  "gcal_synced_at",
  "contacts_birthdays_cache",
  "contacts_birthdays_synced_at",
  "contacts_disconnected",

  // ── Spotify tokens + profile cache + connection flag ──
  "spotify_tokens",
  "spotify_profile",
  "spotify_connected",

  // ── Focus Mode caches + transient runtime state ──
  "fm_photos_cache",
  "fm_selected_photo_id",
  "fm_current_photo_id",
  "fm_pomodoro",
  "weather_cache_v1",
  "dailys_joke_cache",
  "holidays_cache",
  "holidays_fetched_at",
]);

/** Prefixes excluded from the backup (per-instance timers, feed caches, …). */
const EXPORT_EXCLUDED_PREFIXES = [
  "pomodoro_timer_state_",
  "rss_cache_",
  "expense_migrated_",
];

/**
 * Sync-state and routine keys that live in localStorage under their own names
 * (not covered by APP_KEY_PREFIXES). A "Reset all settings" must clear these too:
 * otherwise a stale `drive_sync_connected` flag leaves the Data tab showing
 * "connected to the cloud" even after the account is signed out.
 */
const SYNC_RESET_KEYS = [
  "drive_sync_connected",
  "sync_enabled",
  "sync_device_id",
  "sync_device_info",
  "sync_timestamps",
  "sync_merge_meta",
  "sync_fingerprint",
  "sync_version",
  "sync_last_check",
  "um_routines",
  "um_sync_at",
];

/**
 * A key of the profile in use that a backup may carry. Keys that belong to the
 * browser or to another profile (`isWorkspaceKey` is false for them) are never
 * exported, imported or reset.
 */
const isPortableKey = (key) =>
  (isAppKey(key) || BACKUP_ONLY_KEYS.has(key)) &&
  isWorkspaceKey(key) &&
  !EXPORT_EXCLUDED.has(key) &&
  !EXPORT_EXCLUDED_PREFIXES.some((p) => key.startsWith(p));

/**
 * What a widget's settings hold about notes. A backup carries none of it, for any
 * Notes widget: the widget stays, its text does not.
 */
const NOTE_FIELDS = ["notes", "idx", "text"];

/** `widget_instances` without the text of any note. */
const stripNotesFromInstances = (value) => {
  const settings = value?.state?.widgetSettings;
  if (!settings || typeof settings !== "object") return value;
  const widgetSettings = Object.fromEntries(
    Object.entries(settings).map(([id, own]) => {
      if (!Array.isArray(own?.notes)) return [id, own];
      return [id, Object.fromEntries(Object.entries(own).filter(([field]) => !NOTE_FIELDS.includes(field)))];
    }),
  );
  return { ...value, state: { ...value.state, widgetSettings } };
};

/** An imported `widget_instances` with the notes that are here now. */
const keepNotes = (value, now) => {
  const clean = stripNotesFromInstances(value);
  if (!clean?.state) return clean;
  const widgetSettings = { ...clean.state.widgetSettings };
  for (const [id, own] of Object.entries(now?.state?.widgetSettings ?? {})) {
    if (!Array.isArray(own?.notes)) continue;
    const fields = NOTE_FIELDS.filter((field) => field in own).map((field) => [field, own[field]]);
    widgetSettings[id] = { ...widgetSettings[id], ...Object.fromEntries(fields) };
  }
  return { ...clean, state: { ...clean.state, widgetSettings } };
};

const parseOr = (raw, fallback) => {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

/** Collect only portable app-owned entries into a plain object. */
const collectAppEntries = () => {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!isPortableKey(key)) continue;
    const raw = localStorage.getItem(key);
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = raw;
    }
    data[key] = key === "widget_instances" ? stripNotesFromInstances(parsed) : parsed;
  }
  return data;
};

/** Download a .json file containing all portable settings and data. */
export const exportSettings = () => {
  const payload = {
    undistracted_me: collectAppEntries(),
    exported_at: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `undistracted-me-${todayStr()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Defer revoke: revoking the object URL synchronously can abort the download
  // in some WebKit/Safari timing paths.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** Parse a JSON string and restore all settings, then reload. */
export const importSettings = (jsonString) => {
  let parsed;
  try {
    parsed = JSON.parse(jsonString);
  } catch {
    throw new Error("File is not valid JSON.");
  }
  const data = parsed?.undistracted_me ?? parsed;
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Invalid settings file: expected a JSON object.");
  }
  // Any other JSON file would clear everything below and put nothing back.
  if (!Object.keys(data).some(isPortableKey)) {
    throw new Error("Invalid settings file: it holds no settings.");
  }
  // Clear only portable keys before restoring: leave auth tokens, sync
  // metadata, and separately-synced notes untouched so an import can't wipe them.
  const keysToRemove = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!isPortableKey(key)) continue;
    if (BACKUP_ONLY_KEYS.has(key) && !(key in data)) continue;
    keysToRemove.push(key);
  }
  const widgetsNow = parseOr(localStorage.getItem("widget_instances"), null);
  keysToRemove.forEach((k) => localStorage.removeItem(k));
  for (const [key, val] of Object.entries(data)) {
    if (!isPortableKey(key)) continue; // ignore excluded keys in an old file
    if (key === "widget_instances") {
      const widgets = typeof val === "string" ? parseOr(val, val) : val;
      localStorage.setItem(key, JSON.stringify(keepNotes(widgets, widgetsNow)));
      continue;
    }
    localStorage.setItem(
      key,
      typeof val === "string" ? val : JSON.stringify(val),
    );
  }
  mirrorBlockedSites();
  window.location.reload();
};

/**
 * The service worker blocks from its own mirror of the blocked list, so an
 * import or reset has to reach it: otherwise the old list comes back.
 */
const mirrorBlockedSites = (extra) => {
  try {
    const list = JSON.parse(localStorage.getItem("blocked_sites") || "[]");
    globalThis.chrome?.storage?.local?.set?.({ blocked_sites: Array.isArray(list) ? list : [], ...extra });
  } catch { /* ignore */ }
};

/** Open a file-picker for the user to choose a .json file, then import it. */
export const importFromFile = (onError) => {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json";
  input.onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importSettings(text);
    } catch (err) {
      onError?.(err.message || "Import failed.");
    }
  };
  input.click();
};

/** Clear every localStorage key and reload.
 *  Preserves quickTourSeenVersion so the onboarding tour is not shown again.
 *  Also signs out connected accounts (Google/Spotify): their tokens live in
 *  chrome.storage.local / sessionStorage, outside the localStorage sweep below.
 *  Sync ends first, in every tab: it must not take the empty page for your wish
 *  to delete everything in Google Drive. */
export const resetSettings = async () => {
  stopSync();
  await whenIdle(clearEverything);
  globalThis.location.reload();
};

const clearEverything = async () => {
  // Preserve tour seen status: user has already completed onboarding.
  const tourVersion = useSettingsStore.getState().quickTourSeenVersion;

  // ── Flush connected accounts ────────────────────────────────────────────────
  // Mark Google as user-disconnected so init() won't auto-reconnect the
  // (now-cleared) token on the next page load.
  try { localStorage.setItem('google_user_disconnected', '1'); } catch { /* ignore */ }

  // Flows and their vault key are device-local and never exported: wipe both
  // before reloading so "Reset everything" really means everything.
  const localArea = globalThis.chrome?.storage?.local;
  if (localArea?.get && localArea?.remove) {
    try {
      const all = await localArea.get(null);
      const keys = Object.keys(all ?? {}).filter(
        (key) => key.startsWith('um_flow') || key === 'um_flows_order',
      );
      if (keys.length) await localArea.remove(keys);
      await deleteVaultKey();
    } catch {
      /* best-effort: a locked vault must not block reset */
    }
  }

  // Extension: tokens + caches live in chrome.storage.local (not localStorage).
  try {
    await globalThis.chrome?.storage?.local?.remove?.([
      'google_tokens',
      'gcal_events_cache',
      'gcal_profile_cache',
      'gcal_synced_at',
      'contacts_birthdays_cache',
      'spotify_tokens',
      'spotify_profile',
      'um_routines_sw',
      'um_sync_record',
      'um_sync_points',
      'um_mail_unread',
    ]);
  } catch { /* ignore */ }

  // Web: tokens live in sessionStorage (never persisted across tabs).
  try {
    sessionStorage.removeItem('google_tokens');
    sessionStorage.removeItem('spotify_tokens');
  } catch { /* ignore */ }

  // Only clear app-owned keys of the profile in use: never touch browser,
  // other profiles' or third-party localStorage entries.
  const keysToRemove = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (isAppKey(key) && isWorkspaceKey(key)) keysToRemove.push(key);
  }
  // Sync state is kept under its own localStorage keys: clear those explicitly
  // so resetting doesn't leave a stale "connected to cloud" flag behind.
  keysToRemove.push(...SYNC_RESET_KEYS);
  keysToRemove.forEach((k) => localStorage.removeItem(k));
  mirrorBlockedSites({ um_daily_usage: {} });
  if (tourVersion) {
    localStorage.setItem(
      "undistracted_settings",
      JSON.stringify({
        state: { quickTourSeenVersion: tourVersion },
        version: 0,
      }),
    );
  }
};
