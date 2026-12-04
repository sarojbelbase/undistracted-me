/**
 * Reactive read/write of the local MCP bridge config (`um_mcp`) and its call
 * activity ring (`um_mcp_activity`), both held in chrome.storage.local.
 *
 * The Settings UI only talks to chrome.storage.local here. The service worker
 * watches `um_mcp` in chrome.storage.onChanged and connects or disconnects the
 * bridge on every write, so these hooks never message the SW directly.
 *
 * @since 4.13.0
 */

import { useCallback, useEffect, useState } from 'react';
import { STORAGE_KEYS } from '../constants/storageKeys.js';
import { MCP_DEFAULT_STATE, normalizeMcpConfig } from '../mcp/config.js';
import { humanizeTime } from '../utilities/humanizeTime.js';

/** True when the chrome.storage.local read/write surface is available. */
export function hasStorage() {
  return (
    typeof chrome !== 'undefined' &&
    Boolean(chrome.storage?.local?.get) &&
    Boolean(chrome.storage?.local?.set) &&
    Boolean(chrome.storage?.onChanged)
  );
}

/**
 * Returns a masked display string for a pairing token. Non-empty tokens are
 * never echoed back in full: they collapse to "••••". An empty (unpaired)
 * token returns "".
 *
 * @param {string|undefined} token
 * @returns {string}
 * @since 4.13.0
 */
export function maskToken(token) {
  return typeof token === 'string' && token.trim().length > 0 ? '••••' : '';
}

/**
 * Formats an activity timestamp (epoch ms) as a compact relative label
 * ("just now", "3m ago", "2h ago"). Returns "" for a missing or invalid time.
 *
 * @param {number|undefined} time
 * @param {number} [now] current epoch ms, for render consistency
 * @returns {string}
 * @since 4.13.0
 */
export function formatActivityTime(time, now = Date.now()) {
  if (typeof time !== 'number' || !Number.isFinite(time)) return '';
  return humanizeTime(new Date(time), { now }).compact;
}

/**
 * Coerces a possibly stale `um_mcp_activity` value into a clean list of
 * `{ tool, time, ok }` entries, dropping anything malformed. Returns a fresh
 * array so callers can slice or reverse it without mutating storage.
 *
 * @param {unknown} raw
 * @returns {Array<{ tool: string, time: number, ok: boolean }>}
 * @since 4.13.0
 */
export function normalizeActivity(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const entry of raw) {
    if (!entry || typeof entry.tool !== 'string' || entry.tool === '') continue;
    out.push({
      tool: entry.tool,
      time: typeof entry.time === 'number' ? entry.time : NaN,
      ok: entry.ok === true,
    });
  }
  return out;
}

/**
 * Reactive read of the `um_mcp` config. Subscribes to chrome.storage.local so
 * the service worker's own writes (and any cross-tab change) re-render this
 * hook. Defaults to the normalized MCP defaults when unset or unavailable.
 *
 * @returns {{
 *   config: { enabled: boolean, token: string, allowWrites: boolean,
 *             groups: { blocking: boolean, pocket: boolean, events: boolean, profiles: boolean } },
 *   update: (patch: object) => void
 * }}
 * @since 4.13.0
 */
export function useMcpConfig() {
  const [config, setConfig] = useState(() => normalizeMcpConfig(MCP_DEFAULT_STATE));

  useEffect(() => {
    if (!hasStorage()) return undefined;
    let active = true;

    chrome.storage.local
      .get(STORAGE_KEYS.MCP)
      .then((result) => {
        if (active) setConfig(normalizeMcpConfig(result?.[STORAGE_KEYS.MCP]));
      })
      .catch(() => {});

    const listener = (changes, area) => {
      if (area !== 'local' || !active) return;
      const change = changes[STORAGE_KEYS.MCP];
      if (change) setConfig(normalizeMcpConfig(change.newValue));
    };
    chrome.storage.onChanged.addListener(listener);
    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(listener);
    };
  }, []);

  // Merges a partial patch onto the freshly read config, then writes it back.
  // Reading before writing avoids a stale closure clobbering a concurrent field
  // (e.g. a fast enable + token paste racing across two renders).
  const update = useCallback((patch) => {
    if (!hasStorage() || !patch || typeof patch !== 'object') return;
    chrome.storage.local
      .get(STORAGE_KEYS.MCP)
      .then((result) => {
        const current = normalizeMcpConfig(result?.[STORAGE_KEYS.MCP]);
        const groups = { ...current.groups, ...(patch.groups ?? {}) };
        const next = normalizeMcpConfig({ ...current, ...patch, groups });
        return chrome.storage.local.set({ [STORAGE_KEYS.MCP]: next });
      })
      .catch(() => {});
  }, []);

  return { config, update };
}

/**
 * Reactive read of the `um_mcp_activity` ring buffer. Returns the normalized
 * entries in storage order (most recent last).
 *
 * @returns {Array<{ tool: string, time: number, ok: boolean }>}
 * @since 4.13.0
 */
export function useMcpActivity() {
  const [activity, setActivity] = useState(() => []);

  useEffect(() => {
    if (!hasStorage()) return undefined;
    let active = true;

    chrome.storage.local
      .get(STORAGE_KEYS.MCP_ACTIVITY)
      .then((result) => {
        if (active) setActivity(normalizeActivity(result?.[STORAGE_KEYS.MCP_ACTIVITY]));
      })
      .catch(() => {});

    const listener = (changes, area) => {
      if (area !== 'local' || !active) return;
      const change = changes[STORAGE_KEYS.MCP_ACTIVITY];
      if (change) setActivity(normalizeActivity(change.newValue));
    };
    chrome.storage.onChanged.addListener(listener);
    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(listener);
    };
  }, []);

  return activity;
}
