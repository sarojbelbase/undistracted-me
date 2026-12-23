/**
 * Page Watcher checker: runs in the background service worker.
 *
 * The page owns the watch list (written to chrome.storage.local['watcher:items']
 * via the watcherStore). Here we fetch the pages that are due, extract the
 * meaningful text, compare its hash to the stored signature and write the
 * result back. bg.js fires notifications for any watch that changed.
 */
import { WATCHER_KEYS, DEFAULT_INTERVAL } from "../widgets/watcher/constants";
import { extractText, extractTitle, hashText, truncate, hostFromUrl, applyRegex, extractFirstPrice, extractPrice } from "../widgets/watcher/utils";
import { isOfflineError, isOnline, netFetch } from './online';

const MAX_SNIPPET = 200;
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
const canCheck = (watch) => !watch.selector || typeof DOMParser !== "undefined";

function isDue(watch, now) {
  if (!watch?.enabled) return false;
  if (!watch.lastCheckedAt) return true;
  const interval = watch.interval || DEFAULT_INTERVAL;
  return now - watch.lastCheckedAt >= interval * 60_000;
}

async function fetchHtml(url) {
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
  const patch = { id: watch.id, lastCheckedAt: now, error: null };
  try {
    const html = await fetchHtml(watch.url);
    const text = extractText(html, watch.selector || "");
    // Narrow to just the part the user cares about (a price, a stock flag, …)
    // so noise elsewhere on the page does not flip the signature. When the user
    // watched a whole page (no selector or regex), surface the first price so an
    // e-commerce page shows "$1,299.99" instead of leading nav/header text.
    let extracted = text;
    if (watch.regex) {
      extracted = applyRegex(text, watch.regex);
    } else if (!watch.selector) {
      extracted = extractPrice(html) || extractFirstPrice(text) || text;
    }
    const signature = hashText(extracted);
    let value = truncate(extracted, MAX_SNIPPET);
    if (!value) {
      value = watch.regex
        ? "No match"
        : truncate(extractTitle(html) || hostFromUrl(watch.url), MAX_SNIPPET);
    }

    // Adopt the page <title> when the display name is still just a hostname.
    if (!watch.title || watch.title === hostFromUrl(watch.url)) {
      const t = extractTitle(html);
      if (t) patch.title = truncate(t, 80);
    }

    if (watch.signature == null) {
      // First check: capture the baseline, do not alert.
      return { ...patch, signature, value, prevValue: null, newChange: false, status: "idle" };
    }
    if (signature === watch.signature) {
      // Unchanged: refresh the snippet and clear a transient error state.
      return {
        ...patch,
        value,
        status: watch.status === "error" ? "idle" : watch.status,
        newChange: !!watch.newChange,
      };
    }
    // Re-baseline silently when a whole-page watch now resolves to a price
    // (the page only exposes it via structured data). This is a detection
    // improvement, not a real content change, so do not alert or flag it.
    if (!watch.selector && !watch.regex && !extractFirstPrice(watch.value) && extractFirstPrice(value)) {
      return { ...patch, signature, value, prevValue: null, newChange: false, status: "idle" };
    }
    // Changed.
    return {
      ...patch,
      signature,
      value,
      prevValue: watch.value ?? null,
      newChange: true,
      status: "changed",
      lastChangedAt: now,
    };
  } catch (e) {
    // Not the page's fault: it stays due and is checked when the internet is back.
    if (isOfflineError(e)) return null;
    return { ...patch, status: "error", error: String(e?.message || e) };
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
