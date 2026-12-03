/**
 * Reactive read of the routine last-run map (`um_routine_last_run`).
 *
 * Written by `recordRoutineLastRun` (from the manual Run button, the in-page
 * trigger runtime and the service worker); the Routines UI reads it to show
 * `Ran 2h ago`. Device-local and NOT synced, so each device tracks its own
 * runs. Returns `{ [routineId]: epochMs }`, and `{}` on the web build where
 * `chrome.storage` does not exist.
 *
 * @since 5.1.0
 */
import { useEffect, useState } from 'react';
import { STORAGE_KEYS } from '../constants/storageKeys.js';

const KEY = STORAGE_KEYS.ROUTINE_LAST_RUN;

/** Coerce a possibly stale value into a plain `{ id: epochMs }` map. */
function normalizeLastRun(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [id, ts] of Object.entries(raw)) {
    if (typeof id === 'string' && typeof ts === 'number' && Number.isFinite(ts)) {
      out[id] = ts;
    }
  }
  return out;
}

/** @returns {{ [routineId: string]: number }} */
export function useRoutineLastRun() {
  const [lastRun, setLastRun] = useState({});

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.storage) return undefined;
    let active = true;

    chrome.storage.local
      .get(KEY)
      .then((result) => {
        if (active) setLastRun(normalizeLastRun(result?.[KEY]));
      })
      .catch(() => {});

    const listener = (changes, area) => {
      if (area !== 'local' || !active || !changes[KEY]) return;
      setLastRun(normalizeLastRun(changes[KEY].newValue));
    };
    chrome.storage.onChanged.addListener(listener);
    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(listener);
    };
  }, []);

  return lastRun;
}
