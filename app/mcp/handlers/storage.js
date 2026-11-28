/**
 * Shared `chrome.storage.local` guard for the local MCP handlers.
 *
 * These handlers run in the service worker (`app/bg.js` context), which has no
 * `localStorage`. Every handler goes through `chromeLocal()` so a missing
 * `chrome` throws a clear error the bridge wraps into an error result instead
 * of a raw ReferenceError.
 *
 * @since 4.13.0
 */

/**
 * Returns the guarded `chrome.storage.local` area, or throws when chrome is
 * unavailable (web build, unit tests without a chrome stub).
 *
 * @returns {chrome.storage.StorageArea}
 * @since 4.13.0
 */
export function chromeLocal() {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) {
    throw new Error('This tool requires extension storage and is unavailable in this context.');
  }
  return chrome.storage.local;
}
