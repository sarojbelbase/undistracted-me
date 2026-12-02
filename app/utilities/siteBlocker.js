/**
 * Website Blocker: chrome.declarativeNetRequest dynamic rules CRUD.
 *
 * Blocks distracting sites by adding dynamic `declarativeNetRequest` rules.
 * Blocked domains are stored in localStorage (`blocked_sites`) and synced to
 * chrome.declarativeNetRequest dynamic rules (IDs 1000-1999, the manual range).
 * Profile-owned rules (see `app/profiles/blocking.js`) start at 2000 and must
 * never be touched here.
 *
 * Never blocks:
 *   - chrome://, chrome-extension://, edge://, about://, file://
 *   - The extension's own new-tab page
 *   - Localhost
 */

import { isExtension } from './isExtension';
import { track, TELEMETRY_EVENTS } from './telemetry';
import { STORAGE_KEYS } from '../constants/storageKeys';

// ── Constants ─────────────────────────────────────────────────────────────────

const STORAGE_KEY = 'blocked_sites';

/**
 * Manual block rules live in `[RULE_ID_BASE, RULE_ID_END]`. Profile-owned rules
 * (see `app/profiles/blocking.js`) start at 2000, so the remove filter below is
 * bounded to the manual range and never removes profile rules.
 */
export const RULE_ID_BASE = 1000;
export const RULE_ID_END = 1999;

/** Protocols that should never be blocked. */
const NEVER_BLOCK_PROTOCOLS = [
  'chrome:', 'chrome-extension:', 'chrome-extension://',
  'edge:', 'about:', 'file:', 'data:', 'devtools:',
];

/** Domains that should never be blocked. */
const NEVER_BLOCK_DOMAINS = new Set([
  'localhost', '127.0.0.1', '[::1]',
  'app.undistracted.me',
  'api.undistracted.me',
  'undistracted.me',
  'www.undistracted.me',
]);

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Extract the hostname (domain) from a URL or domain string.
 * Returns null for non-blockable URLs.
 */
export const extractDomain = (urlOrDomain) => {
  if (!urlOrDomain || typeof urlOrDomain !== 'string') return null;

  // Already a bare domain (no protocol)
  if (!urlOrDomain.includes('://') && !urlOrDomain.startsWith('//')) {
    const cleaned = urlOrDomain.replace(/^www\./, '').split('/')[0].split(':')[0].trim().toLowerCase();
    // Never block localhost / the extension's own domain: same guard as the URL path.
    if (NEVER_BLOCK_DOMAINS.has(cleaned)) return null;
    return cleaned || null;
  }

  try {
    const url = new URL(urlOrDomain);
    // Never block special protocols
    if (NEVER_BLOCK_PROTOCOLS.some((p) => url.protocol === p || url.protocol.startsWith(p))) {
      return null;
    }
    const hostname = url.hostname.replace(/^www\./, '').toLowerCase();
    if (NEVER_BLOCK_DOMAINS.has(hostname)) return null;
    return hostname || null;
  } catch {
    return null;
  }
};

// ── Entry shape helpers ───────────────────────────────────────────────────────

/** True when a site entry is a daily-limit entry (allow X minutes per day). */
export const isDailyLimitEntry = (s) =>
  s && typeof s.dailyLimitMinutes === 'number' && s.dailyLimitMinutes > 0;

/**
 * True when a site entry should be persisted: infinite, still within its timed
 * window, or a daily-limit entry (which is a persistent config, not a one-shot).
 */
const isActiveEntry = (s, now) =>
  s.infinite === true ||
  (typeof s.blockedUntil === 'number' && s.blockedUntil > now) ||
  isDailyLimitEntry(s);

/**
 * Domains that produce manual DNR rules (ids 1000-1999). Daily-limit entries
 * are excluded: their rules are owned by the service worker (ids 3000-3999,
 * see `app/utilities/dailyLimits.js`), which blocks them only while their
 * rolling daily usage is over the cap.
 */
const manualBlockable = (entries) =>
  entries.filter((s) => !isDailyLimitEntry(s)).map((s) => s.domain);

// ── Storage ───────────────────────────────────────────────────────────────────

/** Read the blocked sites list from localStorage. */
const readBlockedSites = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return [];

    // Migrate old flat array format ["domain.com"] → [{ domain, blockedUntil }]
    if (data.length > 0 && typeof data[0] === 'string') {
      const migrated = data.map(d => ({ domain: d, blockedUntil: Date.now() + 30 * 60 * 1000 }));
      writeBlockedSites(migrated);
      return migrated;
    }
    return data;
  } catch { return []; }
};

/** Write the blocked sites list to localStorage. */
const writeBlockedSites = (domains) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(domains));
    return true;
  } catch {
    return false;
  }
};

// ── Dynamic Rules ─────────────────────────────────────────────────────────────

/**
 * Build a declarativeNetRequest dynamic rule for a domain.
 * Uses `chrome.runtime.getURL()` for the redirect target (not `extensionPath`)
 *: this is the proven approach from working extensions and Chrome samples.
 */
const buildRule = (domain, ruleId) => {
  const baseUrl = isExtension()
    ? chrome.runtime.getURL('/entries/blocked.html')
    : '/entries/blocked.html';
  // Pass the blocked domain as a query param: DNR strips document.referrer
  const blockedUrl = baseUrl + '?d=' + encodeURIComponent(domain);

  // Use urlFilter: simple, battle-tested, won't match chrome-extension:// URLs.
  // (Previous regexFilter had RE2 "match entire URL" gotchas.)
  return {
    id: ruleId,
    priority: 1,
    action: {
      type: 'redirect',
      redirect: { url: blockedUrl },
    },
    condition: {
      urlFilter: `||${domain}/`,
      resourceTypes: ['main_frame'],
    },
  };
};

/**
 * Add dynamic rules for a list of domains.
 * Each domain gets 1 rule ID, starting from RULE_ID_BASE.
 * Uses getDynamicRules() to find only existing blocker rules (no 9000-ID loop).
 */
const updateDynamicRules = async (domains) => {
  if (!isExtension()) return;

  // Only remove rules that actually exist: not all 9000 IDs
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing
    .filter(r => r.id >= RULE_ID_BASE && r.id <= RULE_ID_END)
    .map(r => r.id);

  const addRules = domains.map((domain, i) =>
    buildRule(domain, RULE_ID_BASE + i),
  );

  try {
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds,
      addRules,
    });
  } catch (err) {
    console.error('[siteBlocker] Failed to update rules:', err);
  }
};

// ── SW / MCP reconciliation ───────────────────────────────────────────────────

/**
 * Adopt blocks written directly to the `blocked_sites` mirror by the service
 * worker (the MCP `block_site` tool, which has no `localStorage`) into the
 * page's `localStorage` source of truth. Runs on page init so an AI-initiated
 * block made while no page was open is visible and survives the next manual
 * block/unblock (which would otherwise re-derive from `localStorage` only).
 *
 * The page entry for a domain always wins on conflict; the mirror only adds
 * domains the page does not already know about.
 *
 * @returns {Promise<void>}
 */
const reconcileFromMirror = async () => {
  if (!isExtension()) return;
  let mirror = [];
  try {
    const { blocked_sites: raw } = await chrome.storage.local.get(STORAGE_KEY);
    mirror = Array.isArray(raw) ? raw : [];
  } catch {
    mirror = [];
  }
  const now = Date.now();
  const mirrorActive = mirror.filter((s) => s && isActiveEntry(s, now));
  const merged = [...readBlockedSites()];
  for (const entry of mirrorActive) {
    if (entry && entry.domain && !merged.some((s) => s.domain === entry.domain)) {
      merged.push(entry);
    }
  }
  merged.sort((a, b) => a.domain.localeCompare(b.domain));
  writeBlockedSites(merged);
  await updateDynamicRules(manualBlockable(merged));
};

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * True while strict blocking is on. When on, manual unblocks and clear-all are
 * refused so blocked sites stay blocked (the "keep it strict" promise). Reads
 * the settings store directly from localStorage; returns false in the service
 * worker (no localStorage) so timed auto-expiry there is never blocked.
 */
const isStrictBlockingOn = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return parsed?.state?.strictBlocking === true;
  } catch {
    return false;
  }
};

/** Block a site for a given duration (minutes). Pass -1 for infinite. */
export const blockSite = async (urlOrDomain, durationMinutes = 30) => {
  const domain = extractDomain(urlOrDomain);
  if (!domain) return readBlockedSites();

  const current = readBlockedSites();
  const existing = current.some(s => s.domain === domain);
  const infinite = durationMinutes === -1;
  const totalDurationMs = infinite ? null : durationMinutes * 60 * 1000;
  const blockedUntil = infinite ? null : Date.now() + totalDurationMs;

  const entry = infinite
    ? { domain, infinite: true, blockedUntil: null, totalDurationMs: null }
    : { domain, blockedUntil, totalDurationMs };

  let updated;
  if (existing) {
    updated = current.map(s => s.domain === domain ? { ...s, ...entry } : s);
  } else {
    updated = [...current, entry];
  }
  updated.sort((a, b) => a.domain.localeCompare(b.domain));

  const now = Date.now();
  const active = updated.filter((s) => isActiveEntry(s, now));
  writeBlockedSites(active);
  await updateDynamicRules(manualBlockable(active));

  // Mirror to chrome.storage.local so the service worker can schedule
  // unblock alarms (the SW has no access to localStorage in MV3).
  if (isExtension()) {
    try {
      await chrome.storage.local.set({ blocked_sites: active });
    } catch { /* ignore */ }
  }

  if (!existing) track(TELEMETRY_EVENTS.BLOCK_SITE_ADDED);

  return active;
};

/**
 * Set a daily time limit (minutes per day) for a site. When the user's tracked
 * time for that site within the rolling 24h window passes the cap, the service
 * worker blocks it until the window rolls over. Produces NO manual DNR rule:
 * the daily-limit rule is owned by the SW (ids 3000-3999).
 *
 * Re-setting an existing site (or changing its minutes) resets the 24h window.
 */
export const setDailyLimit = async (urlOrDomain, minutes) => {
  const domain = extractDomain(urlOrDomain);
  if (!domain) return readBlockedSites();

  const current = readBlockedSites();
  const existing = current.some((s) => s.domain === domain);
  const entry = { domain, dailyLimitMinutes: minutes, dailyAnchor: Date.now() };
  const updated = existing
    ? current.map((s) => (s.domain === domain ? entry : s))
    : [...current, entry];
  updated.sort((a, b) => a.domain.localeCompare(b.domain));

  const active = updated.filter((s) => isActiveEntry(s, Date.now()));
  writeBlockedSites(active);
  await updateDynamicRules(manualBlockable(active));

  if (isExtension()) {
    try {
      await chrome.storage.local.set({ blocked_sites: active });
      // Drop any tracked usage so a changed limit starts a fresh 24h window.
      const r = await chrome.storage.local.get('um_daily_usage');
      const usage = r && r.um_daily_usage && typeof r.um_daily_usage === 'object'
        ? { ...r.um_daily_usage }
        : {};
      delete usage[domain];
      await chrome.storage.local.set({ um_daily_usage: usage });
    } catch { /* ignore */ }
  }

  if (!existing) track(TELEMETRY_EVENTS.BLOCK_SITE_ADDED);

  return active;
};

/** Remove a blocked site. Refused while strict blocking is on. */
export const unblockSite = async (urlOrDomain) => {
  if (isStrictBlockingOn()) return readBlockedSites();
  const domain = extractDomain(urlOrDomain);
  if (!domain) return readBlockedSites();
  const updated = readBlockedSites().filter(s => s.domain !== domain);
  writeBlockedSites(updated);
  await updateDynamicRules(manualBlockable(updated));

  // Mirror to chrome.storage.local so the SW alarm data stays in sync.
  if (isExtension()) {
    try { await chrome.storage.local.set({ blocked_sites: updated }); } catch { /* ignore */ }
  }

  track(TELEMETRY_EVENTS.BLOCK_SITE_REMOVED);

  return updated;
};

/** Check if a URL is currently blocked. */
export const isBlocked = (urlOrDomain) => {
  const domain = extractDomain(urlOrDomain);
  if (!domain) return false;
  const site = readBlockedSites().find(s => s.domain === domain);
  if (!site) return false;
  if (site.infinite) return true;
  return site.blockedUntil > Date.now();
};

/** Get the full list of blocked domains with their remaining time. */
export const getBlockedSites = () => {
  const now = Date.now();
  const all = readBlockedSites();
  // Keep infinite and daily-limit entries; prune only expired one-shot blocks.
  const active = all.filter((s) => isActiveEntry(s, now));
  if (active.length !== all.length) {
    writeBlockedSites(active);
  }
  return active;
};

export const canBlock = (urlOrDomain) => extractDomain(urlOrDomain) !== null;

export const clearBlockedSites = async () => {
  if (isStrictBlockingOn()) return readBlockedSites();
  writeBlockedSites([]);
  await updateDynamicRules([]);
  return [];
};

export const initSiteBlocker = async () => {
  if (!isExtension()) return;
  await reconcileFromMirror();
};

// Adopt MCP block requests from the service worker (which has no localStorage).
// Registered only in document contexts: `window` is undefined in the MV3 worker,
// where `blockSite`/`readBlockedSites` would touch a missing `localStorage`.
if (typeof window !== 'undefined' && isExtension()) {
  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'UM_MCP_BLOCK_SITE' && message.domain) {
      blockSite(message.domain, message.minutes ?? 30).catch(() => {});
    }
  });
}
