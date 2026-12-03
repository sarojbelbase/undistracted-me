/**
 * Reactive read of the hosts the user hid the notch on (`notch_hidden_hosts`).
 *
 * Written by the notch content script (`app/content/notch.js`) when the user
 * picks "Hide on this site", and read here by Appearance to offer a single
 * "Show on all sites" reset. Device-local and NOT synced, so each device keeps
 * its own hide list. Returns `string[]`, empty on the web build where
 * `chrome.storage` does not exist.
 *
 * @since 5.1.0
 */
import { useCallback, useEffect, useState } from 'react';
import { STORAGE_KEYS } from '../constants/storageKeys.js';

const KEY = STORAGE_KEYS.NOTCH_HIDDEN_HOSTS;

/** True when the chrome.storage.local read/write surface is available. */
function hasStorage() {
  return (
    typeof chrome !== 'undefined' &&
    Boolean(chrome.storage?.local?.get) &&
    Boolean(chrome.storage?.local?.remove) &&
    Boolean(chrome.storage?.onChanged)
  );
}

/** Coerce a possibly stale value into a clean list of host strings. */
function normalizeHosts(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter((host) => typeof host === 'string' && host !== '');
}

/**
 * @returns {{
 *   hosts: string[],
 *   clear: () => void
 * }}
 * @since 5.1.0
 */
export function useNotchHiddenHosts() {
  const [hosts, setHosts] = useState([]);

  useEffect(() => {
    if (!hasStorage()) return undefined;
    let active = true;

    chrome.storage.local
      .get(KEY)
      .then((result) => {
        if (active) setHosts(normalizeHosts(result?.[KEY]));
      })
      .catch(() => {});

    const listener = (changes, area) => {
      if (area !== 'local' || !active) return;
      const change = changes[KEY];
      if (change) setHosts(normalizeHosts(change.newValue));
    };
    chrome.storage.onChanged.addListener(listener);
    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(listener);
    };
  }, []);

  // Removing the key (rather than writing []) keeps storage clean; the content
  // script treats a missing list and an empty list the same way.
  const clear = useCallback(() => {
    if (!hasStorage()) return;
    chrome.storage.local.remove(KEY).catch(() => {});
  }, []);

  return { hosts, clear };
}
