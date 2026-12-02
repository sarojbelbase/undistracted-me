/**
 * Connection status helpers for the local MCP bridge.
 *
 * The service worker (bridge.js) writes the `um_mcp_status` key; the Settings
 * UI only reads it. These helpers keep the write side safe: a status write can
 * never throw into the bridge, so the bridge keeps working even if storage is
 * unavailable.
 *
 * @since 5.1.0
 */

import { STORAGE_KEYS } from '../constants/storageKeys.js';

/** Consecutive failed connection attempts before the bridge reports an error. */
export const CONSECUTIVE_FAILURE_LIMIT = 3;

/**
 * Registers one more consecutive connection failure. Pure and testable.
 *
 * @param {number} count current consecutive failure count
 * @returns {{ failures: number, errored: boolean }}
 */
export function nextConsecutiveFailure(count) {
  const failures = (typeof count === 'number' ? count : 0) + 1;
  return { failures, errored: failures >= CONSECUTIVE_FAILURE_LIMIT };
}

/**
 * Writes the `um_mcp_status` key. Fire-and-forget and never throws.
 *
 * @param {{ state: string, port?: number, since?: number }} status
 */
export function writeMcpStatus(status) {
  try {
    if (typeof chrome === 'undefined' || !chrome.storage?.local?.set) return;
    chrome.storage.local.set({ [STORAGE_KEYS.MCP_STATUS]: status }).catch(() => {});
  } catch {
    /* never let a status write throw into the bridge */
  }
}

/**
 * Removes the `um_mcp_status` key (bridge off). Fire-and-forget, never throws.
 */
export function clearMcpStatus() {
  try {
    if (typeof chrome === 'undefined' || !chrome.storage?.local?.remove) return;
    chrome.storage.local.remove(STORAGE_KEYS.MCP_STATUS).catch(() => {});
  } catch {
    /* never let a status write throw into the bridge */
  }
}
