/**
 * Telemetry event names: single source of truth.
 *
 * Every event the app sends is defined here as a constant, so call sites never
 * hardcode magic strings (and renaming an event touches exactly one place).
 * Widget *lifecycle* events (added/removed/duplicated) share a generic verb and
 * are disambiguated by a `widget_type` property derived from the widget config,
 * so a new widget type is tracked automatically with zero new constants.
 *
 * The `WIDGET_EVENT_PREFIX` drives that dynamic naming (see `trackWidgetEvent`
 * in index.js).
 */

export const WIDGET_EVENT_PREFIX = 'widget';

/** Build a widget event name dynamically: `widgetEvent('added')` → "widget_added". */
export const widgetEvent = (verb) => `${WIDGET_EVENT_PREFIX}_${verb}`;

export const TELEMETRY_EVENTS = Object.freeze({
  // ── Session ───────────────────────────────────────────────────────────
  APP_OPENED: 'app_opened',

  // ── Widget lifecycle (one per widget type via `widget_type` prop) ─────
  WIDGET_ADDED: widgetEvent('added'),
  WIDGET_REMOVED: widgetEvent('removed'),
  WIDGET_DUPLICATED: widgetEvent('duplicated'),

  // ── Accounts / integrations ───────────────────────────────────────────
  ACCOUNT_CONNECTED: 'account_connected',
  ACCOUNT_DISCONNECTED: 'account_disconnected',

  // ── Cross-device sync ─────────────────────────────────────────────────
  SYNC_ENABLED: 'sync_enabled',
  SYNC_DISABLED: 'sync_disabled',

  // ── Site blocking ─────────────────────────────────────────────────────
  BLOCK_SITE_ADDED: 'block_site_added',
  BLOCK_SITE_REMOVED: 'block_site_removed',
  BLOCK_PAGE_SHOWN: 'block_page_shown',

  // ── Personalization ───────────────────────────────────────────────────
  BACKGROUND_CHANGED: 'background_changed',
  ACCENT_CHANGED: 'accent_changed',
  MODE_CHANGED: 'mode_changed',

  // ── Profiles ──────────────────────────────────────────────────────────
  PROFILE_SWITCHED: 'profile_switched',

  // ── Local MCP ─────────────────────────────────────────────────────────
  MCP_ENABLED: 'mcp_enabled',
  MCP_DISABLED: 'mcp_disabled',
  MCP_PAIRED: 'mcp_paired',
  MCP_CONNECTED: 'mcp_connected',
  MCP_DISCONNECTED: 'mcp_disconnected',
  MCP_CALL: 'mcp_call',

  // ── Engagement (how long a new tab stays open, what gets used) ─────────
  APP_CLOSED: 'app_closed',
  WIDGET_INTERACTED: 'widget_interacted',
  VIEW_SHOWN: 'view_shown',
  SETTINGS_OPENED: 'settings_opened',

  // ── Dialogs / overlays ────────────────────────────────────────────────
  WIDGET_CATALOG_OPENED: 'widget_catalog_opened',

  // ── Misc features ─────────────────────────────────────────────────────
  SEARCH_USED: 'search_used',
  RAIN_TOGGLED: 'rain_toggled',
  QUICK_TOUR_SHOWN: 'quick_tour_shown',
  QUICK_TOUR_STEP_VIEWED: 'quick_tour_step_viewed',
  QUICK_TOUR_COMPLETED: 'quick_tour_completed',
  QUICK_TOUR_SKIPPED: 'quick_tour_skipped',
  CLIP_SAVED: 'clip_saved',
  TASK_ADDED: 'task_added',
  TASK_COMPLETED: 'task_completed',
});
