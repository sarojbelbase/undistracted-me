/**
 * Page Watcher store. Watches are user data, persisted to chrome.storage.local
 * (localStorage fallback on the web) so the background service worker can read
 * and check them. Mirrors the pocketStore pattern: a module-level snapshot, a
 * listener set, a serialized write chain and a storage.onChanged listener so SW
 * writes propagate to the open page live.
 */
import { WATCHER_KEYS, DEFAULT_META, DEFAULT_INTERVAL } from "./constants";
import { hostFromUrl } from "./utils";

const hasChromeStorage = typeof chrome !== "undefined" && !!chrome?.storage?.local;
const hasWindow = typeof window !== "undefined";

const EMPTY = Object.freeze({
  items: Object.freeze([]),
  meta: DEFAULT_META,
  hydrated: false,
});

let snapshot = null;
const listeners = new Set();
let writeChain = Promise.resolve();
let persistTimer = null;

function emit() {
  for (const fn of listeners) fn(snapshot);
}

function readLocalItems() {
  try {
    return JSON.parse(window.localStorage.getItem(WATCHER_KEYS.items) || "null");
  } catch {
    return null;
  }
}

function readLocalMeta() {
  try {
    return JSON.parse(window.localStorage.getItem(WATCHER_KEYS.meta) || "null");
  } catch {
    return null;
  }
}

async function readRemote() {
  if (hasChromeStorage) {
    const res = await chrome.storage.local.get([WATCHER_KEYS.items, WATCHER_KEYS.meta]);
    return {
      items: Array.isArray(res?.[WATCHER_KEYS.items]) ? res[WATCHER_KEYS.items] : null,
      meta: res?.[WATCHER_KEYS.meta] || null,
    };
  }
  return { items: readLocalItems(), meta: readLocalMeta() };
}

function setSnapshot(next) {
  snapshot = next;
  emit();
}

function persistAll(s) {
  if (hasChromeStorage) {
    return chrome.storage.local.set({
      [WATCHER_KEYS.items]: s.items,
      [WATCHER_KEYS.meta]: s.meta,
    });
  }
  if (hasWindow) {
    window.localStorage.setItem(WATCHER_KEYS.items, JSON.stringify(s.items));
    window.localStorage.setItem(WATCHER_KEYS.meta, JSON.stringify(s.meta));
  }
  return Promise.resolve();
}

function schedulePersist() {
  if (hasChromeStorage) {
    if (persistTimer) return;
    persistTimer = setTimeout(() => {
      persistTimer = null;
      writeChain = writeChain.then(() => persistAll(getSnapshot())).catch(() => {});
    }, 100);
  } else {
    writeChain = writeChain.then(() => persistAll(getSnapshot())).catch(() => {});
  }
}

function attachStorageListener() {
  if (hasChromeStorage) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      const s = getSnapshot();
      let items = s.items;
      let meta = s.meta;
      let changed = false;
      if (changes[WATCHER_KEYS.items]) {
        items = Array.isArray(changes[WATCHER_KEYS.items].newValue)
          ? changes[WATCHER_KEYS.items].newValue
          : [];
        changed = true;
      }
      if (changes[WATCHER_KEYS.meta]) {
        meta = changes[WATCHER_KEYS.meta].newValue || DEFAULT_META;
        changed = true;
      }
      if (changed) setSnapshot({ items, meta, hydrated: true });
    });
  } else if (hasWindow) {
    window.addEventListener("storage", (e) => {
      if (e.key !== WATCHER_KEYS.items && e.key !== WATCHER_KEYS.meta) return;
      readRemote().then(({ items, meta }) => {
        if (items) setSnapshot({ items, meta: meta || DEFAULT_META, hydrated: true });
      });
    });
  }
}

async function hydrate() {
  const { items, meta } = await readRemote();
  setSnapshot({ items: items || [], meta: meta || DEFAULT_META, hydrated: true });
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getSnapshot() {
  return snapshot || EMPTY;
}

export function whenHydrated() {
  if (getSnapshot().hydrated) return Promise.resolve(getSnapshot());
  return new Promise((resolve) => {
    const off = subscribe((s) => {
      if (s.hydrated) {
        off();
        resolve(s);
      }
    });
  });
}

export function flush() {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  const out = writeChain.then(() => persistAll(getSnapshot())).catch(() => {});
  writeChain = out;
  return out;
}

// ─── Actions ──────────────────────────────────────────────────────────────────

export function addWatch({ url, title = "", selector = "", regex = "", interval = DEFAULT_INTERVAL }) {
  const s = getSnapshot();
  const t = Date.now();
  const id = typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${t}-${Math.random().toString(36).slice(2)}`;
  const watch = {
    id,
    url,
    title: (title || "").trim() || hostFromUrl(url),
    selector: (selector || "").trim(),
    regex: (regex || "").trim(),
    interval: interval || DEFAULT_INTERVAL,
    enabled: true,
    createdAt: t,
    signature: null,
    value: null,
    prevValue: null,
    newChange: false,
    lastCheckedAt: null,
    lastChangedAt: null,
    status: "idle",
    error: null,
  };
  setSnapshot({ ...s, items: [watch, ...s.items] });
  schedulePersist();
  return watch;
}

export function updateWatch(id, patch) {
  const s = getSnapshot();
  const items = s.items.map((w) => (w.id === id ? { ...w, ...patch } : w));
  setSnapshot({ ...s, items });
  schedulePersist();
}

export function removeWatch(id) {
  const s = getSnapshot();
  setSnapshot({ ...s, items: s.items.filter((w) => w.id !== id) });
  schedulePersist();
}

export function markSeen(id) {
  updateWatch(id, { newChange: false });
}

export function toggleWatch(id) {
  const w = getSnapshot().items.find((x) => x.id === id);
  if (w) updateWatch(id, { enabled: !w.enabled });
}

export function clearAll() {
  setSnapshot({ ...getSnapshot(), items: [] });
  schedulePersist();
}

export function getPrefs() {
  return getSnapshot().meta?.prefs || DEFAULT_META.prefs;
}

export function updatePrefs(patch) {
  const s = getSnapshot();
  const meta = { ...s.meta, prefs: { ...(s.meta?.prefs || DEFAULT_META.prefs), ...patch } };
  setSnapshot({ ...s, meta });
  schedulePersist();
}

hydrate();
attachStorageListener();
