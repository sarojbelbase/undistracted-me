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

/**
 * Records one call. Synchronous for the in-memory buffer; the storage mirror
 * is best-effort and never throws.
 *
 * @param {string} tool
 * @param {boolean} ok
 * @since 4.13.0
 */
export function logCall(tool, ok) {
  buffer.push({ tool, time: Date.now(), ok: ok === true });
  if (buffer.length > ACTIVITY_LIMIT) buffer = buffer.slice(buffer.length - ACTIVITY_LIMIT);

  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local?.set) {
      const pending = chrome.storage.local.set({ [STORAGE_KEYS.MCP_ACTIVITY]: buffer.slice() });
      if (pending && typeof pending.catch === 'function') pending.catch(() => {});
    }
  } catch {
    /* storage unavailable */
  }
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
