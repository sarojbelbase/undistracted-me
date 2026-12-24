/**
 * Page Watcher checker: runs in the background service worker.
 *
 * The page owns the watch list (written to chrome.storage.local['watcher:items']
 * via the watcherStore). Here the pages that are due are fetched, read and
 * compared (widgets/watcher/reading.js) and the result is written back. bg.js
 * tells about any watch that changed.
 */
import { WATCHER_KEYS, DEFAULT_INTERVAL } from "../widgets/watcher/constants";
import { adoptOldWatch, applyReading, needsTab, readPage } from "../widgets/watcher/reading";
import { isOfflineError, isOnline, netFetch } from './online';

const FETCH_TIMEOUT_MS = 15000;

async function readItems() {
  const res = await chrome.storage.local.get(WATCHER_KEYS.items);
  return Array.isArray(res?.[WATCHER_KEYS.items]) ? res[WATCHER_KEYS.items] : [];
}

/**
 * Chrome's worker has no DOMParser, so a CSS selector cannot be applied there:
 * an open tab checks those watches (watcherPage.js). Comparing the whole page
 * instead would report changes that did not happen.
 */
const canCheck = (watch) => !needsTab(watch) || typeof DOMParser !== "undefined";

function isDue(watch, now) {
  if (!watch?.enabled) return false;
  if (!watch.lastCheckedAt) return true;
  const interval = watch.interval || DEFAULT_INTERVAL;
  return now - watch.lastCheckedAt >= interval * 60_000;
}

/** The page as it comes from the server, before its scripts run. */
export async function fetchPage(url) {
  const res = await netFetch(url, {
    credentials: "omit",
    redirect: "follow",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { Accept: "text/html,application/xhtml+xml" },
  }, { anySite: true });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** Checks one watch and returns the field patch to merge onto it, null without internet. */
async function checkWatch(watch, now) {
  try {
    const look = async () => readPage(await fetchPage(watch.url), watch);
    let reading = await look();
    // Gone is worth a second look: some servers leave things out now and then.
    if (!reading.there && watch.there) reading = await look();
    return { id: watch.id, ...applyReading(adoptOldWatch(watch, reading), reading, now) };
  } catch (e) {
    // Not the page's fault: it stays due and is checked when the internet is back.
    if (isOfflineError(e)) return null;
    return { id: watch.id, lastCheckedAt: now, status: "error", error: String(e?.message || e) };
  }
}

/**
 * Checks every due watch. Returns { checked, changed } where `changed` is the
 * array of post-patch watch objects that changed this run (for bg.js to notify).
 */
export async function runWatcherChecks({ selectorOnly = false } = {}) {
  if (!isOnline()) return { checked: 0, changed: [] };
  const items = await readItems();
  const now = Date.now();
  const due = items.filter((w) => canCheck(w) && (!selectorOnly || w.selector) && isDue(w, now));
  if (!due.length) return { checked: 0, changed: [] };

  const results = await Promise.allSettled(due.map((w) => checkWatch(w, now)));

  // Merge patches onto a fresh read so concurrent user edits are preserved.
  const latest = await readItems();
  const patches = new Map();
  results.forEach((r) => {
    if (r.status === "fulfilled" && r.value) patches.set(r.value.id, r.value);
  });

  const merged = latest.map((it) => {
    const p = patches.get(it.id);
    return p ? { ...it, ...p } : it;
  });

  await chrome.storage.local.set({ [WATCHER_KEYS.items]: merged });

  // Only what changed in this run: a change stays flagged until it is opened.
  const changed = merged.filter((w) => w.lastChangedAt === now && w.status === "changed");
  return { checked: due.length, changed };
}

/**
 * Immediately checks a single watch (the "check now" action). Returns
 * { changed } with at most one entry for notification.
 */
export async function checkWatchNow(id) {
  const items = await readItems();
  const watch = items.find((w) => w.id === id);
  if (!watch || !canCheck(watch)) return { changed: [] };
  const now = Date.now();
  const patch = await checkWatch(watch, now);
  if (!patch) return { changed: [], offline: true };
  // Read again: the list may have changed while the page loaded.
  const merged = (await readItems()).map((it) => (it.id === id ? { ...it, ...patch } : it));
  await chrome.storage.local.set({ [WATCHER_KEYS.items]: merged });
  const changed = merged.filter((w) => w.id === id && w.lastChangedAt === now && w.status === "changed");
  return { changed };
}
