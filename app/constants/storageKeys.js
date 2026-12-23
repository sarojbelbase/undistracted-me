/**
 * Centralized localStorage key registry.
 *
 * Every key used in the app lives here so typos are caught at the
 * import site instead of silently producing empty reads at runtime.
 *
 * Usage:
 *   import { STORAGE_KEYS } from '../constants/storageKeys';
 *   localStorage.getItem(STORAGE_KEYS.EVENTS);
 *   localStorage.getItem(STORAGE_KEYS.widgetSettings('clock'));
 */

export const STORAGE_KEYS = Object.freeze({
  // ── Global settings (Zustand persist) ────────────────────────────────
  SETTINGS: "undistracted_settings",

  // ── Profiles (Zustand persist + device-local mirror) ─────────────────
  PROFILES: "undistracted_profiles",
  /** Active profile id mirror (chrome.storage.local, device-local, NOT synced). */
  PROFILE_ACTIVE_ID: "um_profile_active",
  /** Active profile's blocking config mirror (chrome.storage.local, NOT synced). */
  PROFILE_ACTIVE_BLOCKING: "um_profile_active_blocking",
  /** Active profile's quiet mirror (chrome.storage.local, NOT synced). */
  PROFILE_ACTIVE_QUIET: "um_profile_active_quiet",
  /** Active profile identity mirror for the notch (chrome.storage.local, NOT synced): `{ id, name, accent, isDefault }`. */
  PROFILE_ACTIVE_META: "um_profile_active_meta",
  /** Profile DNR rule ownership map (chrome.storage.local): `{ [ruleId]: profileId }`. */
  PROFILE_RULES: "um_profile_rules",
  /** Profile schedule mirror (chrome.storage.local): minimal slice for the SW. */
  PROFILE_SCHEDULES: "um_profile_schedules",
  /** Manual-hold mirror (chrome.storage.local): `{ untilTs }` until a schedule boundary. */
  PROFILE_HOLD: "um_profile_hold",
  /** Profile the SW last auto-activated on a schedule start (chrome.storage.local): `{ id }`. */
  PROFILE_SCHEDULE_ACTIVATED: "um_profile_schedule_activated",

  // ── Routines ───────────────────────────────────────────────────────────
  /** Routine last-run map (chrome.storage.local, device-local, NOT synced): `{ [routineId]: epochMs }`, capped at 100 entries. */
  ROUTINE_LAST_RUN: "um_routine_last_run",
  /** When the service worker last ran each schedule or site routine (chrome.storage.local): `{ [routineId]: epochMs }`. */
  ROUTINE_SW_FIRED: "um_routine_sw_fired",
  // localStorage: which tab already ran a routine for everyone
  ROUTINE_PAGE_FIRED: "um_routine_page_fired",

  // ── Flows (5.4.0) ──────────────────────────────────────────────────────
  /** Flow id order (chrome.storage.local, device-local, NOT synced): `string[]`. */
  FLOW_ORDER: "um_flows_order",
  /** Last 30 flow run results (chrome.storage.local, NOT synced): `RunResult[]`. */
  FLOW_RUNS: "um_flow_runs",
  /** Recorder draft while recording (chrome.storage.session, RAM only): `{ name, startUrl, steps, startedAt, stepCount }`. */
  FLOW_REC: "um_flow_rec",
  /** Active run pointer (chrome.storage.session, RAM only). */
  FLOW_RUN: "um_flow_run",
  /** Flow id the recorder wants the Flows tab to open after saving (chrome.storage.local). */
  FLOW_OPEN: "um_flow_open",
  /** Returns the per-flow encrypted record key for the given flow id. */
  flowKey: (id) => `um_flow:${id}`,

  // ── Widget system ─────────────────────────────────────────────────────
  WIDGET_INSTANCES: "widget_instances",
  WIDGET_LAYOUT: "widget_grid_layouts",

  /** Returns the per-widget settings key for the given widgetId. */
  widgetSettings: (widgetId) => `widgetSettings_${widgetId}`,

  // ── Widget data ───────────────────────────────────────────────────────
  EVENTS: "widget_events",
  BOOKMARKS: "um_bookmarks",
  // localStorage cache: the colour read from each icon.
  ICON_COLORS: "um_icon_colors",
  COUNTDOWN_EVENTS: "countdown_events",
  COUNTDOWN_PINNED: "countdown_pinned",
  /** Per-widget-instance key for the countdown "already notified" map. */
  COUNTDOWN_NOTIFIED: "cd_notified",
  /** Returns the per-instance pinned state key for the countdown widget. */
  countdownPinned: (widgetId) => `countdown_pinned_${widgetId}`,
  POMODORO: "fm_pomodoro",
  /** Returns the per-instance timer persist key for the pomodoro widget. */
  pomodoroTimerState: (widgetId) => `pomodoro_timer_state_${widgetId}`,
  /** Local tasks list (the Tasks widget's offline list; user content, localStorage). */
  LOCAL_TASKS: "local_tasks",

  // ── Location (centralized coords + sun times) ─────────────────────────
  LOCATION_STATE: "location_state",

  // ── Auto-theme / geolocation ──────────────────────────────────────────
  AUTO_THEME_COORDS: "auto_theme_coords",
  AUTO_THEME_COORDS_SOURCE: "auto_theme_coords_source",

  // ── Focus mode ────────────────────────────────────────────────────────
  PHOTOS_CACHE: "fm_photos_cache",
  FOCUS_TIMEZONES: "fm_world_clocks",

  // ── Notch (top-sites dock) ─────────────────────────────────────────────
  /** Notch settings mirror (chrome.storage.local, NOT synced): `{ enabled, position, modules, options, behavior }`. */
  NOTCH_SETTINGS: "notch_settings",
  /** Notch upcoming-events mirror (chrome.storage.local, NOT synced): `[{ id, title, startMs, endMs }]`. */
  NOTCH_EVENTS: "um_notch_events",
  /** Notch alert feed mirror (chrome.storage.local, NOT synced): `[{ id, type, title, message, at }]`. */
  NOTCH_FEED: "um_notch_feed",
  /** Notch feed seen-at timestamp (chrome.storage.local, NOT synced): epoch ms. */
  NOTCH_FEED_SEEN: "um_notch_feed_seen",
  /** Notch ambient mirror (chrome.storage.local, NOT synced): `{ at, weather, topSites, date }`. */
  NOTCH_AMBIENT: "um_notch_ambient",
  /** Notch countdown mirror (chrome.storage.local, NOT synced): `{ title, targetMs }` or null. */
  NOTCH_COUNTDOWN: "um_notch_countdown",
  /** Hosts the user hid the notch on (chrome.storage.local, NOT synced): `string[]`. */
  NOTCH_HIDDEN_HOSTS: "notch_hidden_hosts",
  /** Notch pomodoro state (chrome.storage.local, NOT synced). */
  NOTCH_POMODORO: "um_notch_pomodoro",
  /** Notch bookmarks state (chrome.storage.local, NOT synced). */
  NOTCH_BOOKMARKS: "um_notch_bookmarks",
  /** Notch tasks state (chrome.storage.local, NOT synced). */
  NOTCH_TASKS: "um_notch_tasks",

  // ── Notes sync (per-note files, discoverable separate from config) ──
  /** note_id → { fileId, label, updatedAt }. Synced inside the config file. */
  NOTES_INDEX: "notes_index",
  /** note_id → deletedAt tombstone map (local-only; blocks re-pull after delete). */
  NOTES_DELETED: "notes_deleted",

  // ── Integrations ──────────────────────────────────────────────────────
  GCAL_CACHE: "gcal_events_cache",
  GCAL_ACCESS_TOKEN: "gcal_access_token",
  GCAL_PROFILE_CACHE: "gcal_profile_cache",
  // chrome.storage.session: the Google tasks last fetched, reused for a few minutes.
  GTASKS_CACHE: "gtasks_cache",
  SPOTIFY_TOKENS: "spotify_tokens",
  SPOTIFY_PROFILE: "spotify_profile",

  // ── Widget caches ─────────────────────────────────────────────────────
  /** Per-feed RSS cache key. */
  rssCache: (feedId) => `rss_cache_${feedId}`,

  // ── Anonymous telemetry ───────────────────────────────────────────────
  /** Stable random install id for PostHog unique-install counts. Not PII. */
  INSTALL_ID: "um_install_id",
  /** Install date, epoch ms (chrome.storage.local). */
  INSTALL_DATE: "um_install_date",
  /** True when the install date was backfilled for a pre-existing install. */
  INSTALL_DATE_ESTIMATED: "um_install_date_estimated",
  /** { opens, widgets, tour, lastOpen } for the uninstall URL (chrome.storage.local). */
  USAGE_SNAPSHOT: "um_usage_snapshot",
  /** Quick Tour outcome: done | skip (localStorage). */
  TOUR_OUTCOME: "um_tour_outcome",

  // ── Pocket (text saves) ────────────────────────────────────────────────
  POCKET_ITEMS: "pocket:items",
  POCKET_FOLDERS: "pocket:folders",
  POCKET_META: "pocket:meta",

  // ── Subscriptions (recurring bills) ────────────────────────────────────
  SUBSCRIPTIONS_ITEMS: "subscriptions:items",
  SUBSCRIPTIONS_META: "subscriptions:meta",
  SUBSCRIPTIONS_NOTIFIED: "subscriptions:notified",

  // ── Local MCP bridge (chrome.storage.local, service-worker only) ────────
  /** Bridge config: { enabled, token, allowWrites, groups }. Written by Settings UI. */
  MCP: "um_mcp",
  /** Call activity ring buffer (last 50 calls), read by the Settings tab. */
  MCP_ACTIVITY: "um_mcp_activity",
  /** Live connection status written by the service worker, read by the AI tab. */
  MCP_STATUS: "um_mcp_status",

  // ── Legacy / migration keys (read-only, never written by new code) ────
  _LEGACY: Object.freeze({
    ACCENT: "app_accent",
    MODE: "app_mode",
    DEFAULT_VIEW: "defaultView",
    DATE_FORMAT: "focusDateFormat",
    WIDGET_ENABLED_IDS: "widget_enabled_ids",
  }),
});
