/**
 * Website Blocker: chrome.declarativeNetRequest dynamic rules CRUD.
 *
 * Blocks distracting sites by adding dynamic `declarativeNetRequest` rules.
 * Blocked domains are stored in localStorage (`blocked_sites`) and synced to
 * chrome.declarativeNetRequest dynamic rules (IDs 1000-1999, the manual range).
 * The list belongs to the browser, not to a profile.
 *
 * Never blocks:
 *   - chrome://, chrome-extension://, edge://, about://, file://
 *   - The extension's own new-tab page
 *   - Localhost
 */

import { isExtension } from './isExtension';
import { track, TELEMETRY_EVENTS } from './telemetry';
import { STORAGE_KEYS } from '../constants/storageKeys';
import { sameValue } from './mirrorStorage';

// ── Constants ─────────────────────────────────────────────────────────────────

const STORAGE_KEY = 'blocked_sites';

/**
 * Manual block rules live in `[RULE_ID_BASE, RULE_ID_END]`. The remove filter
 * below is bounded to this range, so daily-limit rules are never touched.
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

/**
 * The hostname to block for one typed or given address, or null when it is no
 * site. "youtube" means youtube.com. For input nobody has checked yet: a word
 * that is not a hostname makes a rule the browser refuses.
 */
export const toHostname = (word) => {
  const domain = extractDomain(word);
  if (!domain) return null;
  let host;
  try {
    host = new URL(`https://${domain.includes('.') ? domain : `${domain}.com`}`).hostname;
  } catch {
    return null;
  }
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+$/.test(host) ? host : null;
};

/**
 * What a `urlFilter` can hold. One domain outside this makes the browser refuse
 * the whole update, so it is left out instead of stopping every other block.
 */
const FITS_A_RULE = /^[\w.\-:[\]]+$/;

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
 * Domains that need a manual DNR rule (ids 1000-1999) right now: forever blocks
 * and running timed blocks, whether or not the site also has a daily limit. A
 * daily limit alone needs none: the service worker owns those rules (ids
 * 3000-3999, see `app/utilities/dailyLimits.js`) and applies them over the cap.
 */
const manualBlockable = (entries, now = Date.now()) =>
  entries
    .filter((s) => (s.infinite === true || s.blockedUntil > now) && FITS_A_RULE.test(s.domain))
    .map((s) => s.domain);

/** When an entry stops blocking by itself. A daily limit alone has no running block. */
export const endsAt = (s) => (s.infinite ? Infinity : s.blockedUntil ?? 0);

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
 * Make the manual rules redirect exactly these domains. Each domain gets one
 * rule ID, starting from RULE_ID_BASE.
 */
const applyManualRules = async (domains) => {
  // Only the manual range: daily-limit rules are not ours.
  const existing = (await chrome.declarativeNetRequest.getDynamicRules())
    .filter((r) => r.id >= RULE_ID_BASE && r.id <= RULE_ID_END);
  const addRules = domains.map((domain, i) => buildRule(domain, RULE_ID_BASE + i));
  const shape = (rules) =>
    rules.map((r) => `${r.condition?.urlFilter} ${r.action?.redirect?.url}`).sort().join('\n');
  if (shape(existing) === shape(addRules)) return;
  // Removing the ids being added too keeps two writers at once from colliding.
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [...existing, ...addRules].map((r) => r.id),
    addRules,
  });
};

const updateDynamicRules = async (domains) => {
  if (!isExtension()) return;
  try {
    await applyManualRules(domains);
  } catch (err) {
    console.error('[siteBlocker] Failed to update rules:', err);
  }
};

// ── SW / MCP reconciliation ───────────────────────────────────────────────────

/**
 * Bring the manual rules in line with the mirrored list. Safe in the service
 * worker (no localStorage). Leaves the rules alone when no list was ever saved.
 */
export const syncManualRulesFromMirror = async () => {
  if (!isExtension()) return;
  const { blocked_sites: list } = await chrome.storage.local.get(STORAGE_KEY);
  if (!Array.isArray(list)) return;
  await applyManualRules(manualBlockable(list.filter((s) => s?.domain)));
};

/**
 * Merge the `blocked_sites` mirror into the page's `localStorage` list and write
 * the result back, so both agree. Runs on page init so a block made while no
 * page was open (the MCP `block_site` tool) is visible and survives the next
 * manual block or unblock.
 *
 * The page entry for a domain wins unless the mirror's block ends later.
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
  const merged = readBlockedSites().filter((s) => isActiveEntry(s, now));
  for (const entry of mirror) {
    if (!entry?.domain || !isActiveEntry(entry, now)) continue;
    const i = merged.findIndex((s) => s.domain === entry.domain);
    if (i === -1) merged.push(entry);
    else if (endsAt(entry) > endsAt(merged[i])) merged[i] = { ...merged[i], ...entry };
  }
  merged.sort((a, b) => a.domain.localeCompare(b.domain));
  writeBlockedSites(merged);
  await updateDynamicRules(manualBlockable(merged));
  // Not a plain string compare: storage hands keys back in its own order.
  if (!sameValue(mirror, merged)) {
    try { await chrome.storage.local.set({ blocked_sites: merged }); } catch { /* ignore */ }
  }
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

/**
 * Block a site for a given duration (minutes). Pass -1 for infinite.
 *
 * Also runs in the service worker (right-click menu), which in Chrome has no
 * localStorage: the list it changes there is the mirror.
 */
export const blockSite = async (urlOrDomain, durationMinutes = 30, { counted = false } = {}) => {
  const domain = extractDomain(urlOrDomain);
  if (!domain) return readBlockedSites();

  const inWorker = typeof localStorage === 'undefined';
  const current = inWorker
    ? (await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY] ?? []
    : readBlockedSites();
  const previous = current.find(s => s.domain === domain);
  const existing = Boolean(previous);
  const infinite = durationMinutes === -1;
  const totalDurationMs = infinite ? null : durationMinutes * 60 * 1000;
  const blockedUntil = infinite ? null : Date.now() + totalDurationMs;

  const entry = infinite
    ? { domain, infinite: true, blockedUntil: null, totalDurationMs: null }
    : { domain, infinite: false, blockedUntil, totalDurationMs };

  // A right-click block never shortens a running one, and strict blocking holds
  // the settings form to the same (the worker cannot read that switch).
  if (previous && endsAt(previous) > endsAt(entry) && (inWorker || isStrictBlockingOn())) return current;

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
    // Open pages keep their own copy of the list, so their next write would
    // drop a block made in the worker: tell them (see the listener below).
    if (inWorker) {
      chrome.runtime.sendMessage({ type: 'UM_MCP_BLOCK_SITE', domain, minutes: durationMinutes, counted: true })
        ?.catch(() => {});
    }
  }

  if (!existing && !counted) track(TELEMETRY_EVENTS.BLOCK_SITE_ADDED);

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
  const previous = current.find((s) => s.domain === domain);
  const existing = Boolean(previous);
  const entry = { domain, dailyLimitMinutes: minutes, dailyAnchor: Date.now() };
  // Strict blocking: a limit only gets tighter, and time already used counts.
  const lockedLimit = isStrictBlockingOn() ? previous?.dailyLimitMinutes : undefined;
  if (lockedLimit && minutes > lockedLimit) return current;
  // Under strict blocking a running block stays, with the limit underneath it.
  if (previous && endsAt(previous) > Date.now() && isStrictBlockingOn()) {
    const { infinite, blockedUntil, totalDurationMs } = previous;
    Object.assign(entry, { infinite, blockedUntil, totalDurationMs });
  }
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
      if (!lockedLimit) {
        const r = await chrome.storage.local.get('um_daily_usage');
        const usage = r && r.um_daily_usage && typeof r.um_daily_usage === 'object'
          ? { ...r.um_daily_usage }
          : {};
        delete usage[domain];
        await chrome.storage.local.set({ um_daily_usage: usage });
      }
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
  // The worker enforces daily limits from the mirror, so clear that too.
  if (isExtension()) {
    try { await chrome.storage.local.set({ blocked_sites: [], um_daily_usage: {} }); } catch { /* ignore */ }
  }
  return [];
};

export const initSiteBlocker = async () => {
  if (!isExtension()) return;
  await reconcileFromMirror();
};

// Adopt blocks made in the service worker (the MCP tool and the right-click
// menu), which has no localStorage. Registered only in document contexts:
// `window` is undefined in the MV3 worker.
if (typeof window !== 'undefined' && isExtension()) {
  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'UM_MCP_BLOCK_SITE' && message.domain) {
      blockSite(message.domain, message.minutes ?? 30, { counted: message.counted === true }).catch(() => {});
    }
  });
}
