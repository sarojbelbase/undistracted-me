/**
 * DataHub: a single shared, timestamped store for all API-fetched data.
 *
 * Canvas, Focus Mode and the background service worker all read and write
 * through this one hub instead of running independent fetch/poll cycles.
 *
 * Storage: `chrome.storage.local['um_datahub']` (falls back to localStorage in
 * dev/web). Every entry is namespaced and stamped with `updatedAt` on write:
 *
 *   {
 *     stocks:   { data, symbolsKey, updatedAt },
 *     weather:  { data, aqiData, lat, lon, updatedAt },
 *     rss:      { data, updatedAt },
 *     gcal:     { data, updatedAt },
 *     holidays: { data, updatedAt },
 *     joke:     { data, updatedAt },
 *   }
 *
 * Consumers subscribe via `subscribe()` and read a synchronous snapshot via
 * `getEntrySnapshot()`, so live background updates (SW prefetch) propagate
 * without any page-side polling interval.
 */

import { sameValue } from "../utilities/mirrorStorage";

const HUB_KEY = "um_datahub";

const hasChromeStorage =
  typeof chrome !== "undefined" &&
  typeof chrome.storage?.local?.get === "function";
const hasWindow = typeof window !== "undefined";

const EMPTY = Object.freeze({});

let snapshot = null; // { [ns]: entry } | null until first read
const listeners = new Map(); // listener → the namespace it reads, if only one
let storageListenerAttached = false;

// Serialize writes so concurrent writers (e.g. SW prefetch alarms) can't
// clobber each other with a stale read-modify-write.
let writeChain = Promise.resolve();

/** Tell the listeners of the namespaces in `changed`, or all of them. */
function emit(changed) {
  // Per-listener isolation: a single throwing listener must not abort the rest
  // (and, since emit() runs inside writeEntry's write-chain, a throw would
  // otherwise reject a subsequent write). Matches sharedClock._notify().
  for (const [fn, namespace] of listeners) {
    if (changed && namespace && !changed.includes(namespace)) continue;
    try {
      fn();
    } catch (err) {
      console.error("[dataHub] listener error:", err);
    }
  }
}

/**
 * Take a hub that was written elsewhere. A namespace that did not change keeps
 * its object, so what reads it does not render again.
 */
function adopt(next) {
  const before = snapshot ?? EMPTY;
  const merged = {};
  const changed = [];
  for (const ns of new Set([...Object.keys(before), ...Object.keys(next)])) {
    const old = before[ns];
    if (old && next[ns] && old.updatedAt === next[ns].updatedAt && sameValue(old, next[ns])) {
      merged[ns] = old;
      continue;
    }
    changed.push(ns);
    if (ns in next) merged[ns] = next[ns];
  }
  if (!changed.length) return;
  snapshot = merged;
  emit(changed);
}

function attachStorageListener() {
  if (storageListenerAttached) return;
  storageListenerAttached = true;

  if (hasChromeStorage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      const change = changes[HUB_KEY];
      if (!change) return;
      adopt(change.newValue ?? EMPTY);
    });
  } else if (hasWindow) {
    window.addEventListener("storage", (e) => {
      if (e.key !== HUB_KEY) return;
      let next = EMPTY;
      try {
        if (e.newValue) next = JSON.parse(e.newValue);
      } catch { /* unreadable: treat as empty */ }
      adopt(next);
    });
  }
}

async function readRaw() {
  if (snapshot) return snapshot;
  // Keeps the copy read below current. The worker never subscribes, so without
  // this it would answer from, and write back over, what it read once.
  attachStorageListener();
  const wasUnhydrated = !snapshot;
  if (hasChromeStorage) {
    try {
      const result = await chrome.storage.local.get(HUB_KEY);
      snapshot = result?.[HUB_KEY] ?? EMPTY;
    } catch {
      snapshot = EMPTY;
    }
  } else if (hasWindow) {
    try {
      snapshot = JSON.parse(localStorage.getItem(HUB_KEY) || "null") ?? EMPTY;
    } catch {
      snapshot = EMPTY;
    }
  } else {
    snapshot = EMPTY;
  }
  // First hydration silently mutated `snapshot` from null → a real object.
  // Notify subscribers so useSyncExternalStore re-renders without each hook
  // having to paper over it with a separate `hydrated` flag.
  if (wasUnhydrated) emit();
  return snapshot;
}

async function persist(hub) {
  if (hasChromeStorage) {
    try {
      await chrome.storage.local.set({ [HUB_KEY]: hub });
    } catch {
      /* ignore */
    }
  } else if (hasWindow) {
    try {
      localStorage.setItem(HUB_KEY, JSON.stringify(hub));
    } catch {
      /* ignore */
    }
  }
}

/**
 * Subscribe to hub changes, of one namespace when given. Returns an unsubscribe
 * function.
 */
export function subscribe(listener, namespace) {
  listeners.set(listener, namespace);
  attachStorageListener();
  return () => listeners.delete(listener);
}

// Coalesce bursts of writes (e.g. the service worker's multi-namespace prefetch)
// into a single full-hub serialize + storage write. The in-memory `snapshot` and
// `emit()` stay immediate: only the durable `persist` is debounced, so N rapid
// writeEntry/removeEntry calls produce one storage round-trip instead of N.
let persistTimer = null;

function schedulePersist() {
  if (persistTimer != null) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persist(snapshot).catch(() => {});
  }, 100);
}

/** Synchronous snapshot of the whole hub (stable reference). */
export function getSnapshot() {
  return snapshot ?? EMPTY;
}

/** Synchronous snapshot of one namespace's entry (stable reference). */
export function getEntrySnapshot(namespace) {
  return (snapshot ?? EMPTY)[namespace];
}

/** Read one namespace's entry (hydrates the snapshot on first call). */
export async function readEntry(namespace) {
  const hub = await readRaw();
  return hub[namespace] ?? null;
}

/** Write one namespace's entry, stamping `updatedAt`. */
export function writeEntry(namespace, data, meta = {}) {
  writeChain = writeChain.then(async () => {
    const hub = {
      ...(await readRaw()),
      [namespace]: { data, updatedAt: Date.now(), ...meta },
    };
    snapshot = hub;
    // Notify subscribers immediately: don't gate live propagation on the
    // storage round-trip.
    emit([namespace]);
    schedulePersist();
  });
  return writeChain;
}

/** Remove one namespace's entry. */
export function removeEntry(namespace) {
  writeChain = writeChain.then(async () => {
    const hub = { ...(await readRaw()) };
    delete hub[namespace];
    snapshot = hub;
    emit([namespace]);
    schedulePersist();
  });
  return writeChain;
}
