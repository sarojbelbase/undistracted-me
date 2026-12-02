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
 * Rule id range (dynamic rules; manual = 1000-1999, profile = 2000-2999):
 *   - daily-limit blocks: [3000, 3999] (this module)
 *
 * Time is counted only while a site's tab is the active tab in a focused,
 * non-idle window. A periodic 1-minute alarm samples the focused tab and a
 * second pass reconciles which daily-limit rules should be live.
 *
 * @since 5.0.0
 */

import { isDailyLimitEntry, extractDomain } from './siteBlocker';

// ─── Constants ────────────────────────────────────────────────────────────────

const BLOCKED_SITES_KEY = 'blocked_sites';
const DAILY_USAGE_KEY = 'um_daily_usage';
const DAILY_TICK_ALARM = 'UM_DAILY_TICK';

export const DAILY_RULE_ID_BASE = 3000;
export const DAILY_RULE_ID_END = 3999;

const DAY_MS = 24 * 60 * 60 * 1000;
const TICK_PERIOD_MIN = 1;
/** Cap the per-tick elapsed delta so a suspended SW never double-counts. */
const MAX_DT_MS = 2 * 60 * 1000;

// ─── Module state ─────────────────────────────────────────────────────────────

let focusedWindowId = null; // number | null (null = no focused Chrome window)
let isIdle = false;
let lastTickTs = Date.now();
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
 * `{ usedMs, resetTs, blocked }`. Used by `getBlockSource` (profiles/blocking.js)
 * so the blocked interstitial can describe a daily-limit block.
 */
export async function getDailyBlockState(entry, now = Date.now()) {
  const usage = await readUsage();
  const { anchorTs, usedMs } = resolveWindow(usage[entry.domain], entry, now);
  const limitMs = entry.dailyLimitMinutes * 60 * 1000;
  return { usedMs, resetTs: anchorTs + DAY_MS, blocked: usedMs >= limitMs };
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
  const dt = Math.min(now - lastTickTs, MAX_DT_MS);
  lastTickTs = now;

  if (dt > 0 && !isIdle && focusedWindowId != null) {
    const mirror = await readMirror();
    const dailyDomains = new Set(mirror.filter(isDailyLimitEntry).map((s) => s.domain));
    const target = await activeDomain(focusedWindowId);
    if (target && dailyDomains.has(target)) {
      const usage = await readUsage();
      const entry = mirror.find((s) => s.domain === target);
      const { anchorTs, usedMs } = resolveWindow(usage[target], entry, now);
      usage[target] = { anchorTs, usedMs: usedMs + dt };
      await writeUsage(usage);
    }
  }

  await syncDailyRules(now);
}

async function activeDomain(windowId) {
  try {
    const tabs = await chrome.tabs.query({ active: true, windowId });
    const url = tabs && tabs[0] && tabs[0].url;
    return url ? extractDomain(url) : null;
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

  chrome.windows?.onFocusChanged?.addListener((windowId) => {
    focusedWindowId = windowId === chrome.windows.WINDOW_ID_NONE ? null : windowId;
  });

  chrome.idle?.onStateChanged?.addListener((state) => {
    isIdle = state !== 'active';
  });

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

  // Best-effort seed of the focused window on a fresh SW load, so tracking
  // starts without waiting for the next focus change.
  chrome.windows?.getLastFocused?.()
    .then((w) => {
      if (w && w.focused) focusedWindowId = w.id;
    })
    .catch(() => {});

  lastTickTs = Date.now();
  ensureTickAlarm().catch(() => {});
  syncDailyRules().catch(() => {});
}
