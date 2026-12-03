/**
 * Page Watcher: constants and shared shapes.
 *
 * Watches are user data, persisted to chrome.storage.local (with a localStorage
 * fallback on the web) so the background service worker can read and check them.
 * This module stays PURE (no React / DOM) because the SW checker imports it.
 */

export const WATCHER_KEYS = Object.freeze({
  items: "watcher:items",
  meta: "watcher:meta",
  /** Draft handed from the context menu (or other entry points) to pre-fill the
   *  Add dialog. Read + cleared by the widget on mount. */
  draft: "watcher:pending_draft",
});

/** Check intervals the user can pick for a single watch (minutes). */
export const INTERVAL_OPTIONS = Object.freeze([
  { value: 5, label: "Every 5 min" },
  { value: 15, label: "Every 15 min" },
  { value: 30, label: "Every 30 min" },
  { value: 60, label: "Every hour" },
  { value: 360, label: "Every 6 hours" },
  { value: 1440, label: "Daily" },
]);

/** Default check interval for new watches, in minutes. */
export const DEFAULT_INTERVAL = 30;

export const DEFAULT_META = Object.freeze({
  schema: 1,
  prefs: Object.freeze({
    /** Max watch rows shown on the compact card face. */
    widgetItems: 4,
  }),
});

/**
 * Shape of a single watch entry (written by the page store, checked by the SW):
 * {
 *   id: string,            // uuid
 *   url: string,           // absolute URL
 *   title: string,         // display name (hostname or page <title>)
 *   selector: string,      // "" = whole page, else a CSS selector to narrow
 *   regex: string,         // "" = compare the whole extracted text, else a
 *                          //   regex whose match is extracted + compared
 *   interval: number,      // minutes between checks
 *   enabled: boolean,
 *   createdAt: number,
 *   signature: string|null,   // hash of the latest extracted text
 *   value: string|null,       // latest display snippet
 *   prevValue: string|null,   // previous snippet (for the change view)
 *   newChange: boolean,       // unread change flag
 *   lastCheckedAt: number|null,
 *   lastChangedAt: number|null,
 *   status: 'idle'|'checking'|'changed'|'error',
 *   error: string|null,
 * }
 */
