/**
 * Last-run bookkeeping for routines.
 *
 * A routine's most recent run is recorded device-locally in
 * `chrome.storage.local` under `STORAGE_KEYS.ROUTINE_LAST_RUN` as
 * `{ [routineId]: epochMs }`. It is deliberately NOT a field on
 * `ProfileDef.routines`: runs are high-frequency writes that must not churn the
 * sync shard, and the value is only meaningful on the device that ran it.
 *
 * Writes are serialized through a module-level promise chain so two routines
 * firing in the same tick cannot interleave a read-modify-write and drop one
 * entry. Best-effort: a web build (no `chrome.storage`) is a no-op.
 *
 * @since 5.1.0
 */

import { STORAGE_KEYS } from '../constants/storageKeys.js';

/** Cap on the number of last-run entries kept per device. */
const MAX_LAST_RUN_ENTRIES = 100;

const KEY = STORAGE_KEYS.ROUTINE_LAST_RUN;

let _queue = Promise.resolve();

function hasStorage() {
  return (
    typeof chrome !== 'undefined' &&
    Boolean(chrome.storage?.local?.get) &&
    Boolean(chrome.storage?.local?.set)
  );
}

async function _write(routineId) {
  if (!hasStorage()) return;
  if (typeof routineId !== 'string' || !routineId) return;

  let map = {};
  try {
    const result = await chrome.storage.local.get(KEY);
    const raw = result?.[KEY];
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      for (const [id, ts] of Object.entries(raw)) {
        if (typeof ts === 'number' && Number.isFinite(ts)) map[id] = ts;
      }
    }
  } catch {
    map = {};
  }

  map[routineId] = Date.now();

  // Cap: keep only the most recent MAX_LAST_RUN_ENTRIES entries.
  const ids = Object.keys(map);
  if (ids.length > MAX_LAST_RUN_ENTRIES) {
    ids.sort((a, b) => map[a] - map[b]);
    for (const id of ids.slice(0, ids.length - MAX_LAST_RUN_ENTRIES)) delete map[id];
  }

  try {
    await chrome.storage.local.set({ [KEY]: map });
  } catch {
    /* best-effort: a failed write is dropped, not surfaced */
  }
}

/**
 * Record a routine's last-run timestamp. Fire-and-forget: writes are serialized
 * through a chain so concurrent fires never lose an entry.
 *
 * @param {string} routineId The id of the routine that just ran.
 * @returns {Promise<void>}
 */
export function recordRoutineLastRun(routineId) {
  _queue = _queue.then(() => _write(routineId)).catch(() => {});
  return _queue;
}
