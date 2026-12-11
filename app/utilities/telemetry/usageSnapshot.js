/**
 * Usage snapshot for the uninstall URL: { opens, widgets, tour, lastOpen } in
 * chrome.storage.local. Written once per app open, never during render.
 */

import { STORAGE_KEYS } from '../../constants/storageKeys';

/** Quick Tour outcome: done | skip | seen | none. */
export function deriveTourOutcome({ outcome, seenVersion }) {
  if (outcome === 'done' || outcome === 'skip') return outcome;
  return seenVersion ? 'seen' : 'none';
}

export function readTourOutcome() {
  try { return localStorage.getItem(STORAGE_KEYS.TOUR_OUTCOME); } catch { return null; }
}

export function saveTourOutcome(outcome) {
  try { localStorage.setItem(STORAGE_KEYS.TOUR_OUTCOME, outcome); } catch { /* ignore */ }
}

/**
 * @param {{ widgets: number, tour: string }} cur
 */
export async function writeUsageSnapshot({ widgets, tour }) {
  try {
    const store = typeof chrome !== 'undefined' ? chrome?.storage?.local : null;
    if (!store) return;
    const got = await store.get(STORAGE_KEYS.USAGE_SNAPSHOT);
    const prev = got[STORAGE_KEYS.USAGE_SNAPSHOT] ?? {};
    await store.set({
      [STORAGE_KEYS.USAGE_SNAPSHOT]: {
        opens: (Number(prev.opens) || 0) + 1,
        widgets,
        tour,
        lastOpen: Date.now(),
      },
    });
  } catch { /* best effort */ }
}
