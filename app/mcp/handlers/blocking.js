/**
 * Local MCP handlers for the "blocking" tool group.
 *
 * Runs in the service worker (`app/bg.js` context): no `localStorage`, no
 * React. `list_blocked_sites` reads the `blocked_sites` mirror written by
 * `siteBlocker.blockSite`. `block_site` does NOT call `blockSite`: that helper
 * reads and writes `localStorage`, which is absent in the SW, so it would
 * clobber the other manual blocks. Instead it merges into the mirror and
 * applies the manual `declarativeNetRequest` rules directly.
 *
 * @since 4.13.0
 */

import { extractDomain, canBlock, isDailyLimitEntry, RULE_ID_BASE, RULE_ID_END } from '../../utilities/siteBlocker';
import { chromeLocal } from './storage';

/** The manual-block mirror key. `siteBlocker.blockSite` writes this literal. */
const BLOCKED_SITES_KEY = 'blocked_sites';

/** Longest finite block the MCP tool will accept: one week (10080 minutes). */
const MAX_BLOCK_MINUTES = 7 * 24 * 60;

/**
 * Normalize the `minutes` argument for `block_site`. `-1` means infinite;
 * any other finite value is clamped to `[1, MAX_BLOCK_MINUTES]`; anything
 * else falls back to the 30-minute default.
 *
 * @param {unknown} value
 * @returns {number}
 * @since 4.13.0
 */
function normalizeMinutes(value) {
  if (value === -1) return -1;
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 30;
  return Math.min(Math.max(1, n), MAX_BLOCK_MINUTES);
}

/**
 * Filter blocked-site mirror entries to the currently active ones.
 *
 * @param {Array} sites Mirror entries: `{domain, blockedUntil, totalDurationMs, infinite?}`.
 * @param {number} now Epoch ms.
 * @returns {Array<{domain: string, infinite: boolean, remainingMs: number|null}>}
 * @since 4.13.0
 */
export function filterBlockedSites(sites, now) {
  if (!Array.isArray(sites)) return [];
  return sites
    .filter(
      (s) =>
        s &&
        (s.infinite === true ||
          (typeof s.blockedUntil === 'number' && s.blockedUntil > now)),
    )
    .map((s) => ({
      domain: s.domain,
      infinite: s.infinite === true,
      remainingMs: s.infinite ? null : Math.max(0, s.blockedUntil - now),
    }));
}

/** Build a manual DNR rule, mirroring `siteBlocker.buildRule`. */
function buildManualRule(domain, ruleId) {
  const baseUrl = chrome.runtime.getURL('/entries/blocked.html');
  return {
    id: ruleId,
    priority: 1,
    action: { type: 'redirect', redirect: { url: `${baseUrl}?d=${encodeURIComponent(domain)}` } },
    condition: { urlFilter: `||${domain}/`, resourceTypes: ['main_frame'] },
  };
}

/** Re-sync manual DNR rules (ids 1000-1999) from the active domain list. */
async function applyManualRules(domains) {
  if (typeof chrome === 'undefined' || !chrome.declarativeNetRequest) return;
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing
    .filter((r) => r.id >= RULE_ID_BASE && r.id <= RULE_ID_END)
    .map((r) => r.id);
  const addRules = domains.map((domain, i) => buildManualRule(domain, RULE_ID_BASE + i));
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
}

/**
 * `list_blocked_sites`: active manual blocks as `{domain, infinite, remainingMs}`.
 * @since 4.13.0
 */
export async function listBlockedSites() {
  const storage = chromeLocal();
  const result = await storage.get(BLOCKED_SITES_KEY);
  const sites = Array.isArray(result?.[BLOCKED_SITES_KEY]) ? result[BLOCKED_SITES_KEY] : [];
  return filterBlockedSites(sites, Date.now());
}

/**
 * `block_site`: block a domain for `minutes` (default 30, -1 for infinite).
 * @since 4.13.0
 */
export async function blockSite(args = {}) {
  const raw = args?.site;
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error('A site to block is required.');
  }
  if (!canBlock(raw)) {
    throw new Error(`"${raw}" cannot be blocked.`);
  }
  const domain = extractDomain(raw);
  const minutes = normalizeMinutes(args?.minutes);
  const storage = chromeLocal();

  const result = await storage.get(BLOCKED_SITES_KEY);
  const current = Array.isArray(result?.[BLOCKED_SITES_KEY]) ? result[BLOCKED_SITES_KEY] : [];

  const now = Date.now();
  const infinite = minutes === -1;
  const entry = infinite
    ? { domain, infinite: true, blockedUntil: null, totalDurationMs: null }
    : { domain, blockedUntil: now + minutes * 60 * 1000, totalDurationMs: minutes * 60 * 1000 };

  const exists = current.some((s) => s?.domain === domain);
  let updated = exists
    ? current.map((s) => (s?.domain === domain ? entry : s))
    : [...current, entry];
  updated = updated.filter(
    (s) =>
      s &&
      (s.infinite === true || (typeof s.blockedUntil === 'number' && s.blockedUntil > now)),
  );
  updated.sort((a, b) => a.domain.localeCompare(b.domain));

  await storage.set({ [BLOCKED_SITES_KEY]: updated });
  await applyManualRules(
    updated.filter((s) => !isDailyLimitEntry(s)).map((s) => s.domain),
  );

  // Notify any open extension page so it adopts this block into its
  // `localStorage` view. The page-side `siteBlocker.blockSite` is the manual
  // source of truth and would otherwise clobber this SW-only entry on its
  // next write. Fire-and-forget: with no open page the block still lands in
  // the mirror + DNR and is reconciled on next page load.
  try {
    chrome.runtime.sendMessage({ type: 'UM_MCP_BLOCK_SITE', domain, minutes }).catch(() => {});
  } catch { /* ignore */ }

  return filterBlockedSites(updated, now);
}
