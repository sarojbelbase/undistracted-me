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
  /** The tab in which a part is being picked for the dialog, and for which watch. */
  pick: "watcher:picking",
});

/** Minutes between two checks. Their names are in copy.js. */
export const INTERVALS = Object.freeze([5, 15, 30, 60, 360, 1440]);

/** Default check interval for new watches, in minutes. */
export const DEFAULT_INTERVAL = 30;

export const DEFAULT_META = Object.freeze({
  schema: 1,
  prefs: Object.freeze({}),
});

/**
 * Shape of a single watch entry (written by the page store, checked by the SW):
 * {
 *   id: string,            // uuid
 *   url: string,           // absolute URL
 *   title: string,         // its name: typed, or the page title
 *   kind: string,          // 'price' | 'word' | 'page' | 'part' (see reading.js);
 *                          //   missing on an older watch until its next check
 *   word: string,          // kind 'word': what to look for
 *   part: string,          // kind 'part': what the picked part is called
 *   selector: string,      // where the part is, "" = the whole page
 *   regex: string,         // narrows a part further; kept for older watches
 *   interval: number,      // minutes between checks
 *   enabled: boolean,
 *   createdAt: number,
 *   signature: string|null,   // the last reading, hashed. null = never read
 *   there: boolean,           // is it on the page
 *   value: string|null,       // what a row shows, null when it is not there
 *   text: string|undefined,   // all of a long part, to find the changed words
 *   seen: object|undefined,   // kind 'page': the hashed blocks of the last checks
 *   prevValue: string|null,   // the value before the last change
 *   history: array|undefined, // last changes, newest first:
 *                             //   { at, type: 'price'|'text'|'appeared'|'gone'|'new', from, to, more }
 *   newChange: boolean,       // unread change flag
 *   lastCheckedAt: number|null,
 *   lastChangedAt: number|null,
 *   status: 'idle'|'changed'|'error',
 *   error: string|null,
 * }
 */
