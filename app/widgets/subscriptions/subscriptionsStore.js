/**
 * subscriptionsStore: the single access point for Subscriptions data
 * (chrome.storage.local). UI components, the MCP handlers and the service
 * worker go through here; nothing touches chrome.storage / localStorage
 * directly. Mirrors app/widgets/pocket/pocketStore.js.
 *
 * Keys: "subscriptions:items", "subscriptions:meta" (schema 1).
 * Pure logic (nextRenewal, totals, formatting) lives in utils.js /
 * renewalDate.js.
 */

import { SUBSCRIPTIONS_KEYS } from './constants';

const hasChromeStorage =
  typeof chrome !== 'undefined' &&
  typeof chrome.storage?.local?.get === 'function';
const hasWindow = typeof window !== 'undefined';

const ALL_KEYS = [SUBSCRIPTIONS_KEYS.items, SUBSCRIPTIONS_KEYS.meta];

const DEFAULT_META = Object.freeze({
  schema: 1,
  prefs: {
    showMonthlyTotal: true,
  },
});

const EMPTY = Object.freeze({
  items: Object.freeze([]),
  meta: DEFAULT_META,
  hydrated: false,
});

let snapshot = null; // { items, meta, hydrated }
const listeners = new Set();
let writeChain = Promise.resolve();
let persistTimer = null;

// ---------------------------------------------------------------------------
// Internal plumbing
// ---------------------------------------------------------------------------

function emit() {
  for (const l of listeners) {
    try {
      l();
    } catch {
      /* a broken listener must not break the store */
    }
  }
}

function mergeMeta(raw) {
  if (!raw || typeof raw !== 'object') return DEFAULT_META;
  return {
    ...DEFAULT_META,
    ...raw,
    prefs: { ...DEFAULT_META.prefs, ...(raw.prefs || {}) },
  };
}

function readLocal() {
  try {
    const read = (key, fallback) => {
      const raw = localStorage.getItem(key);
      if (raw == null) return fallback;
      return JSON.parse(raw);
    };
    const items = read(SUBSCRIPTIONS_KEYS.items, []);
    const meta = mergeMeta(read(SUBSCRIPTIONS_KEYS.meta, null));
    return { items, meta };
  } catch {
    return { items: [], meta: DEFAULT_META };
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota / private mode: data stays in memory only */
  }
}

function readRemote() {
  return new Promise((resolve) => {
    if (!hasChromeStorage) return resolve(readLocal());
    chrome.storage.local.get(ALL_KEYS, (res) => {
      if (chrome.runtime?.lastError) return resolve(readLocal());
      const items = Array.isArray(res?.[SUBSCRIPTIONS_KEYS.items])
        ? res[SUBSCRIPTIONS_KEYS.items]
        : [];
      const meta = mergeMeta(res?.[SUBSCRIPTIONS_KEYS.meta]);
      resolve({ items, meta });
    });
  });
}

function persistAll(s) {
  if (hasChromeStorage) {
    // Single storage.set for both keys → exactly one onChanged echo.
    writeChain = writeChain.then(
      () =>
        new Promise((resolve) => {
          chrome.storage.local.set(
            {
              [SUBSCRIPTIONS_KEYS.items]: s.items,
              [SUBSCRIPTIONS_KEYS.meta]: s.meta,
            },
            () => resolve(),
          );
        }),
    );
  } else if (hasWindow) {
    writeLocal(SUBSCRIPTIONS_KEYS.items, s.items);
    writeLocal(SUBSCRIPTIONS_KEYS.meta, s.meta);
  }
}

function setSnapshot(next) {
  snapshot = next;
  emit();
}

function schedulePersist() {
  if (hasChromeStorage) {
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      persistTimer = null;
      const s = snapshot;
      if (!s) return;
      persistAll(s);
    }, 100);
  } else {
    const s = snapshot;
    if (!s) return;
    persistAll(s);
  }
}

function attachStorageListener() {
  if (hasChromeStorage) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      const s = snapshot ?? EMPTY;
      let next = s;
      if (changes[SUBSCRIPTIONS_KEYS.items]) next = { ...next, items: changes[SUBSCRIPTIONS_KEYS.items].newValue ?? [] };
      if (changes[SUBSCRIPTIONS_KEYS.meta]) next = { ...next, meta: mergeMeta(changes[SUBSCRIPTIONS_KEYS.meta].newValue) };
      if (next === s) return;
      setSnapshot({ ...next, hydrated: true });
    });
  } else if (hasWindow) {
    window.addEventListener('storage', (e) => {
      if (!e.key || !ALL_KEYS.includes(e.key)) return;
      setSnapshot({ ...readLocal(), hydrated: true });
    });
  }
}

function hydrate() {
  readRemote().then((next) => {
    setSnapshot({ ...next, hydrated: true });
  });
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSnapshot() {
  return snapshot ?? EMPTY;
}

/** Resolve once hydrated (or immediately if already hydrated). */
export function whenHydrated() {
  if (getSnapshot().hydrated) return Promise.resolve();
  return new Promise((resolve) => {
    const unsub = subscribe(() => {
      if (getSnapshot().hydrated) {
        unsub();
        resolve();
      }
    });
  });
}

/** Flush any pending write (used by the service worker before it may suspend). */
export async function flush() {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
    const s = snapshot;
    if (s) persistAll(s);
  }
  await writeChain;
}

// --- Items ---------------------------------------------------------------

/** Add a subscription, or replace it when an item with the same id exists. */
export function saveSub(sub) {
  const s = getSnapshot();
  const exists = s.items.some((i) => i.id === sub.id);
  const items = exists
    ? s.items.map((i) => (i.id === sub.id ? sub : i))
    : [...s.items, sub];
  setSnapshot({ ...s, items });
  schedulePersist();
  return sub;
}

/**
 * Remove a subscription and return what was removed (undefined when the id is
 * unknown) so a caller can offer Undo through saveSub.
 */
export function removeSub(id) {
  const s = getSnapshot();
  const removed = s.items.find((i) => i.id === id);
  setSnapshot({ ...s, items: s.items.filter((i) => i.id !== id) });
  schedulePersist();
  return removed;
}

export function togglePause(id) {
  const s = getSnapshot();
  setSnapshot({
    ...s,
    items: s.items.map((i) => (i.id === id ? { ...i, paused: !i.paused } : i)),
  });
  schedulePersist();
}

export function clearAll() {
  const s = getSnapshot();
  setSnapshot({ ...s, items: [] });
  schedulePersist();
}

// --- Meta / prefs --------------------------------------------------------

/** Current prefs, merged over defaults (safe to read pre-hydration). */
export function getPrefs() {
  const s = getSnapshot();
  return { ...DEFAULT_META.prefs, ...(s.meta?.prefs || {}) };
}

export function updatePrefs(patch) {
  const s = getSnapshot();
  const prefs = { ...s.meta.prefs, ...patch };
  setSnapshot({ ...s, meta: { ...s.meta, prefs } });
  schedulePersist();
}

hydrate();
attachStorageListener();
