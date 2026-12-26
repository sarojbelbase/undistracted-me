/**
 * Daily time limits: track per-site "active tab" time and block a site once its
 * rolling 24h allowance is used up.
 *
 * Runs in the service worker only: no `localStorage`, no React. The page-side
 * config (a `{ domain, dailyLimitMinutes, dailyAnchor }` entry in the
 * `blocked_sites` mirror) is read from `chrome.storage.local`; tracked usage
 * lives in `chrome.storage.local['um_daily_usage']` = `{ [domain]: { anchorTs,
 * usedMs } }`.
 *
 * Rule id range (dynamic rules; manual = 1000-1999):
 *   - daily-limit blocks: [3000, 3999] (this module)
 *
 * Time is counted only while a site's tab is the active tab in a focused window
 * and someone is there, or the tab is playing sound. A periodic 1-minute alarm
 * samples the focused tab and a second pass reconciles which daily-limit rules
 * should be live. Chrome stops the worker between ticks, so nothing a tick
 * needs is kept in module variables.
 *
 * @since 5.0.0
 */

import { isDailyLimitEntry, extractDomain } from './siteBlocker';

// ─── Constants ────────────────────────────────────────────────────────────────

const BLOCKED_SITES_KEY = 'blocked_sites';
const DAILY_USAGE_KEY = 'um_daily_usage';
const DAILY_TICK_ALARM = 'UM_DAILY_TICK';
/** When the last tick ran (chrome.storage.session): survives worker restarts. */
const LAST_TICK_KEY = 'um_daily_last_tick';
/** No input for this long and the person is taken to be away. */
const IDLE_AFTER_S = 60;

export const DAILY_RULE_ID_BASE = 3000;
export const DAILY_RULE_ID_END = 3999;

const DAY_MS = 24 * 60 * 60 * 1000;
const TICK_PERIOD_MIN = 1;
/** Cap the per-tick elapsed delta so a suspended SW never double-counts. */
const MAX_DT_MS = 2 * 60 * 1000;

// ─── Module state ─────────────────────────────────────────────────────────────

let inited = false;

// ─── Storage helpers ──────────────────────────────────────────────────────────

async function readMirror() {
  try {
    const r = await chrome.storage.local.get(BLOCKED_SITES_KEY);
    return Array.isArray(r[BLOCKED_SITES_KEY]) ? r[BLOCKED_SITES_KEY] : [];
  } catch {
    return [];
  }
}

async function readUsage() {
  try {
    const r = await chrome.storage.local.get(DAILY_USAGE_KEY);
    const v = r[DAILY_USAGE_KEY];
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

async function writeUsage(obj) {
  try {
    await chrome.storage.local.set({ [DAILY_USAGE_KEY]: obj });
  } catch { /* storage unavailable */ }
}

// ─── Window math ──────────────────────────────────────────────────────────────

/**
 * Resolve a domain's rolling window: adopt the entry's `dailyAnchor` on first
 * sight, then roll the anchor forward (whole 24h steps) whenever the window has
 * expired, resetting `usedMs` to 0 each roll.
 */
function resolveWindow(record, entry, now) {
  let anchorTs =
    record && typeof record.anchorTs === 'number'
      ? record.anchorTs
      : typeof entry.dailyAnchor === 'number'
        ? entry.dailyAnchor
        : now;
  let usedMs = record && typeof record.usedMs === 'number' ? record.usedMs : 0;
  while (anchorTs + DAY_MS <= now) {
    anchorTs += DAY_MS;
    usedMs = 0;
  }
  return { anchorTs, usedMs };
}

/**
 * Public, side-effect-free snapshot of a daily-limit entry's state:
 * `{ usedMs, resetTs, blocked }`.
 */
export async function getDailyBlockState(entry, now = Date.now()) {
  const usage = await readUsage();
  const { anchorTs, usedMs } = resolveWindow(usage[entry.domain], entry, now);
  const limitMs = entry.dailyLimitMinutes * 60 * 1000;
  return { usedMs, resetTs: anchorTs + DAY_MS, blocked: usedMs >= limitMs };
}

/**
 * Who blocks this domain and until when, for the blocked page and the notch:
 * the block list (`until` null means forever) or a daily limit (`daily`, `until`
 * is when it resets).
 *
 * @param {string} domainOrUrl
 * @returns {Promise<{ source: 'manual'|null, until?: number|null, daily?: boolean }>}
 */
export async function getBlockSource(domainOrUrl) {
  const domain = extractDomain(domainOrUrl);
  if (!domain) return { source: null };
  const entry = (await readMirror()).find((s) => s?.domain === domain);
  if (!entry) return { source: null };
  if (entry.infinite || entry.blockedUntil > Date.now()) {
    return { source: 'manual', until: entry.blockedUntil ?? null };
  }
  if (isDailyLimitEntry(entry)) {
    const state = await getDailyBlockState(entry);
    if (state.blocked) return { source: 'manual', until: state.resetTs, daily: true };
  }
  return { source: null };
}

// ─── DNR rules ────────────────────────────────────────────────────────────────

function urlFilterToDomain(urlFilter) {
  if (typeof urlFilter !== 'string') return null;
  const m = /^\|\|(.+?)\/$/.exec(urlFilter);
  return m ? m[1] : null;
}

function buildDailyRule(domain, ruleId) {
  const blockedUrl =
    chrome.runtime.getURL('/entries/blocked.html') + '?d=' + encodeURIComponent(domain);
  return {
    id: ruleId,
    priority: 1,
    action: { type: 'redirect', redirect: { url: blockedUrl } },
    condition: { urlFilter: `||${domain}/`, resourceTypes: ['main_frame'] },
  };
}

/**
 * Reconcile daily-limit DNR rules (3000-3999) so exactly the currently-capped
 * domains are redirected. Rebuilds only when the blocked set changed.
 */
async function reconcileDailyRules(blockedDomains) {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const existingDaily = existing.filter(
    (r) => r.id >= DAILY_RULE_ID_BASE && r.id <= DAILY_RULE_ID_END,
  );
  const existingSet = new Set(
    existingDaily.map((r) => urlFilterToDomain(r.condition?.urlFilter)).filter(Boolean),
  );

  const desired = [...blockedDomains].sort();
  const desiredSet = new Set(desired);
  const same =
    existingSet.size === desiredSet.size &&
    [...desiredSet].every((d) => existingSet.has(d));
  if (same) return;

  const removeRuleIds = existingDaily.map((r) => r.id);
  const addRules = desired.map((d, i) => buildDailyRule(d, DAILY_RULE_ID_BASE + i));
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
}

// ─── Core pass ────────────────────────────────────────────────────────────────

/** Resolve all daily entries, persist any rolled windows, then reconcile rules. */
async function syncDailyRules(now = Date.now()) {
  const mirror = await readMirror();
  const daily = mirror.filter(isDailyLimitEntry);
  if (daily.length === 0) {
    await reconcileDailyRules([]);
    return;
  }

  const usage = await readUsage();
  const blocked = new Set();
  const next = {};
  for (const entry of daily) {
    const { anchorTs, usedMs } = resolveWindow(usage[entry.domain], entry, now);
    next[entry.domain] = { anchorTs, usedMs };
    if (usedMs >= entry.dailyLimitMinutes * 60 * 1000) {
      blocked.add(entry.domain);
    }
  }
  await writeUsage(next);
  await reconcileDailyRules(blocked);
}

/** Sample the focused tab and add its active time to the daily counter. */
async function tick(now = Date.now()) {
  const dt = await takeElapsed(now);

  if (dt > 0) {
    const target = await watchedDomain();
    const mirror = await readMirror();
    // A rule blocks the subdomains too (m.youtube.com), so their time counts.
    const covering = mirror.filter(
      (s) => isDailyLimitEntry(s) && (target === s.domain || target?.endsWith(`.${s.domain}`)),
    );
    if (covering.length) {
      const usage = await readUsage();
      for (const entry of covering) {
        const { anchorTs, usedMs } = resolveWindow(usage[entry.domain], entry, now);
        usage[entry.domain] = { anchorTs, usedMs: usedMs + dt };
      }
      await writeUsage(usage);
    }
  }

  await syncDailyRules(now);
}

/** Time since the previous tick (capped), moving the mark to `now`. */
async function takeElapsed(now) {
  try {
    const { [LAST_TICK_KEY]: last } = await chrome.storage.session.get(LAST_TICK_KEY);
    await chrome.storage.session.set({ [LAST_TICK_KEY]: now });
    return typeof last === 'number' ? Math.min(now - last, MAX_DT_MS) : 0;
  } catch {
    return 0;
  }
}

/** `'active'`, `'idle'` or `'locked'` (callback form: every browser has it). */
const idleState = () =>
  new Promise((resolve) => {
    try {
      chrome.idle.queryState(IDLE_AFTER_S, resolve);
    } catch {
      resolve('active');
    }
  });

/**
 * The site being watched right now: the active tab of the focused window, while
 * someone is there. A tab playing sound counts too, or a video watched without
 * touching the mouse would stop counting after a minute.
 */
async function watchedDomain() {
  try {
    const win = await chrome.windows.getLastFocused();
    if (!win?.focused) return null;
    const state = await idleState();
    if (state === 'locked') return null;
    const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
    if (!tab?.url || (state === 'idle' && !tab.audible)) return null;
    return extractDomain(tab.url);
  } catch {
    return null;
  }
}

// ─── Alarm management ─────────────────────────────────────────────────────────

/** Ensure the tick alarm exists iff at least one daily-limit entry is set. */
async function ensureTickAlarm() {
  const mirror = await readMirror();
  const hasDaily = mirror.some(isDailyLimitEntry);
  const existing = await chrome.alarms.get(DAILY_TICK_ALARM);
  if (hasDaily && !existing) {
    await takeElapsed(Date.now()); // the first tick counts from here
    chrome.alarms.create(DAILY_TICK_ALARM, { periodInMinutes: TICK_PERIOD_MIN });
  } else if (!hasDaily && existing) {
    chrome.alarms.clear(DAILY_TICK_ALARM);
  }
}

// ─── Init ─────────────────────────────────────────────────────────────────────

/** Register listeners + alarm, then reconcile. Idempotent per SW load. */
export function initDailyLimits() {
  if (inited) return;
  inited = true;

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === DAILY_TICK_ALARM) {
      tick(Date.now()).catch(() => {});
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[BLOCKED_SITES_KEY]) {
      ensureTickAlarm().catch(() => {});
      syncDailyRules().catch(() => {});
    }
  });

  ensureTickAlarm().catch(() => {});
  syncDailyRules().catch(() => {});
}
