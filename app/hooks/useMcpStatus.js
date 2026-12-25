/**
 * Reactive read of the bridge connection status (`um_mcp_status`).
 *
 * The service worker (app/mcp/bridge.js) writes this key; the Settings UI only
 * reads it. Before this key existed the AI tab could not tell "paired" from
 * "connected", which is why it could never show a live status.
 *
 * Shape written by the service worker:
 *   { state: 'connected' | 'error' | 'idle' | 'refused' | 'replaced',
 *     port?: number, since?: number, until?: number }
 *
 * The key is absent when the bridge is off, so `null` means "no signal", and
 * the UI must degrade to a "waiting" state instead of claiming anything.
 *
 * @since 5.1.0
 */
import { useEffect, useState } from 'react';
import { STORAGE_KEYS } from '../constants/storageKeys.js';

const KEY = STORAGE_KEYS.MCP_STATUS;
const STATES = ['connected', 'error', 'idle', 'refused', 'replaced'];

function hasStorage() {
  return (
    typeof chrome !== 'undefined' &&
    Boolean(chrome.storage?.local?.get) &&
    Boolean(chrome.storage?.onChanged)
  );
}

/** Coerce a possibly stale value into a clean status, or null. */
export function normalizeMcpStatus(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    state: STATES.includes(raw.state) ? raw.state : 'idle',
    port: Number.isInteger(raw.port) ? raw.port : null,
    since: typeof raw.since === 'number' ? raw.since : null,
  };
}

/** @returns {{ state: string, port: number|null, since: number|null } | null} */
export function useMcpStatus() {
  const [status, setStatus] = useState(null);

  useEffect(() => {
    if (!hasStorage()) return undefined;
    let active = true;

    chrome.storage.local
      .get(KEY)
      .then((result) => {
        if (active) setStatus(normalizeMcpStatus(result?.[KEY]));
      })
      .catch(() => {});

    const listener = (changes, area) => {
      if (area !== 'local' || !active || !changes[KEY]) return;
      setStatus(normalizeMcpStatus(changes[KEY].newValue));
    };
    chrome.storage.onChanged.addListener(listener);
    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(listener);
    };
  }, []);

  return status;
}
