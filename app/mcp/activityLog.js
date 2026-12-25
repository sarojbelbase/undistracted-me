/**
 * In-memory call log for the local MCP bridge.
 *
 * A ring buffer of the last 50 calls, each `{ tool, time, ok }`. Mirrored to
 * chrome.storage.local under STORAGE_KEYS.MCP_ACTIVITY so the Settings tab can
 * render it. Tool arguments and results are NEVER recorded, only the tool name,
 * a timestamp and the ok flag.
 *
 * @since 4.13.0
 */
import { STORAGE_KEYS } from '../constants/storageKeys.js';
import { ACTIVITY_LIMIT } from './config.js';

let buffer = [];
let restoring = null;

const trim = (list) => list.slice(-ACTIVITY_LIMIT);

/**
 * Takes back the calls saved by an earlier run of the service worker, once.
 * Without it the first call after a restart would write over them.
 */
function restore(storage) {
  restoring ??= Promise.resolve(storage.get?.(STORAGE_KEYS.MCP_ACTIVITY))
    .then((stored) => {
      const saved = stored?.[STORAGE_KEYS.MCP_ACTIVITY];
      if (Array.isArray(saved)) buffer = trim([...saved, ...buffer]);
    })
    .catch(() => {});
  return restoring;
}

/**
 * Records one call. Synchronous for the in-memory buffer; the storage mirror
 * follows a moment later, is best-effort and never throws.
 *
 * @param {string} tool
 * @param {boolean} ok
 * @since 4.13.0
 */
export function logCall(tool, ok) {
  buffer = trim([...buffer, { tool, time: Date.now(), ok: ok === true }]);

  const storage = globalThis.chrome?.storage?.local;
  if (!storage?.set) return;
  restore(storage)
    .then(() => storage.set({ [STORAGE_KEYS.MCP_ACTIVITY]: buffer.slice() }))
    .catch(() => {});
}

/**
 * Returns a copy of the in-memory ring buffer (most recent call last).
 *
 * @returns {Array<{ tool: string, time: number, ok: boolean }>}
 * @since 4.13.0
 */
export function getActivity() {
  return buffer.slice();
}
