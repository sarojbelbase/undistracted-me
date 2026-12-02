/**
 * Profile blocking: declarativeNetRequest dynamic rules owned by the active
 * profile.
 *
 * The service worker cannot read localStorage, so the active profile's blocking
 * config is mirrored to chrome.storage.local under `um_profile_active_blocking`
 * (written by `applier.js`). This module turns that config into DNR rules,
 * records which profile owns each rule (DNR rules carry no metadata), and can
 * reconcile stale ownership after a crash.
 *
 * Rule id ranges (dynamic rules; Chrome/Firefox limit 5000):
 *   - manual blocks: [1000, 1999] (see `app/utilities/siteBlocker.js`)
 *   - profile blocks: [2000, 2999] (this module)
 *
 * SW-safe: no DOM, no localStorage, no React/Zustand. Only chrome.storage.local,
 * chrome.declarativeNetRequest and small pure helpers.
 *
 * @since 4.9.0
 */

import { STORAGE_KEYS } from '../constants/storageKeys';
import { extractDomain, isDailyLimitEntry } from '../utilities/siteBlocker';
import { getDailyBlockState } from '../utilities/dailyLimits';
import { scheduleWindowEnd } from './schedule';

// ─── Rule id range ────────────────────────────────────────────────────────────

/** Profile-owned dynamic rule ids start here (manual rules are 1000-1999). */
export const PROFILE_RULE_ID_BASE = 2000;
/** Profile-owned dynamic rule ids end here (inclusive). */
export const PROFILE_RULE_ID_END = 2999;

/** The number of rule ids reserved for profile-owned rules. */
const PROFILE_RULE_SPAN = PROFILE_RULE_ID_END - PROFILE_RULE_ID_BASE + 1;

/**
 * True when `id` falls inside the profile-owned rule id range.
 * @since 4.9.0
 */
export function isProfileRuleId(id) {
  return Number.isInteger(id) && id >= PROFILE_RULE_ID_BASE && id <= PROFILE_RULE_ID_END;
}

// ─── Pure helpers ─────────────────────────────────────────────────────────────

/** Extract `domain` from a `||domain/` urlFilter, or null. */
function urlFilterToDomain(urlFilter) {
  if (typeof urlFilter !== 'string') return null;
  const match = /^\|\|(.+?)\/$/.exec(urlFilter);
  return match ? match[1] : null;
}

/** Normalize a raw sites list into a deduped, trimmed domain array. */
function normalizeSites(sites) {
  if (!Array.isArray(sites)) return [];
  const seen = new Set();
  const out = [];
  for (const site of sites) {
    const domain = extractDomain(site);
    if (!domain || seen.has(domain)) continue;
    seen.add(domain);
    out.push(domain);
  }
  return out;
}

/** Build a profile-owned DNR rule for a domain (identical shape to manual). */
function buildProfileRule(domain, ruleId) {
  const blockedUrl =
    chrome.runtime.getURL('/entries/blocked.html') + '?d=' + encodeURIComponent(domain);
  return {
    id: ruleId,
    priority: 1,
    action: { type: 'redirect', redirect: { url: blockedUrl } },
    condition: { urlFilter: `||${domain}/`, resourceTypes: ['main_frame'] },
  };
}

// ─── Storage helpers ──────────────────────────────────────────────────────────

/** Read the ownership map `{ [ruleId]: profileId }` from storage. */
async function readOwnership() {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.PROFILE_RULES);
    const map = result[STORAGE_KEYS.PROFILE_RULES];
    return map && typeof map === 'object' && !Array.isArray(map) ? map : {};
  } catch {
    return {};
  }
}

/** Write the ownership map back to storage. */
async function writeOwnership(map) {
  try {
    await chrome.storage.local.set({ [STORAGE_KEYS.PROFILE_RULES]: map });
  } catch { /* storage unavailable */ }
}

/** Read the mirrored active profile blocking config, or null. */
async function readActiveBlocking() {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.PROFILE_ACTIVE_BLOCKING);
    const config = result[STORAGE_KEYS.PROFILE_ACTIVE_BLOCKING];
    return config && typeof config === 'object' && typeof config.id === 'string'
      ? config
      : null;
  } catch {
    return null;
  }
}

/**
 * Compute the end of the active profile's schedule window, or null.
 *
 * Reads the schedule mirror (`um_profile_schedules`), finds the entry for
 * `profileId`, and passes its `schedule` to `scheduleWindowEnd`. Returns null
 * when the mirror is missing, the profile has no entry, the schedule is
 * disabled or the current instant is not inside a window.
 *
 * @param {string} profileId Id of the profile to look up.
 * @returns {Promise<number|null>} Epoch ms of the window end, or null.
 * @since 4.11.0
 */
async function profileScheduleEnd(profileId) {
  try {
    const result = await chrome.storage.local.get(STORAGE_KEYS.PROFILE_SCHEDULES);
    const schedules = result[STORAGE_KEYS.PROFILE_SCHEDULES];
    if (!Array.isArray(schedules)) return null;
    const entry = schedules.find((p) => p?.id === profileId);
    if (!entry) return null;
    return scheduleWindowEnd(entry.schedule, new Date());
  } catch {
    return null;
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Apply the active profile's blocking sites as DNR rules.
 *
 * Diff: removes every existing profile-owned rule, then re-adds one rule per
 * desired site (contiguous ids from `PROFILE_RULE_ID_BASE`). Manual rules are
 * never touched. The ownership map is rebuilt from the new rules, so any stale
 * entry (from a crash, a prior profile, or a deleted profile) is dropped.
 *
 * @param {string} profileId Id of the profile that owns these rules.
 * @param {{ sites?: string[], mode?: string }} blocking Normalized blocking config.
 * @returns {Promise<void>}
 * @since 4.9.0
 */
export async function applyProfileBlocking(profileId, blocking) {
  const sites = normalizeSites(blocking?.sites);

  if (sites.length > PROFILE_RULE_SPAN) {
    // More sites than the reserved range: keep the first N, drop the rest.
    console.warn('[profiles/blocking] too many blocking sites for the profile rule range');
    sites.length = PROFILE_RULE_SPAN;
  }

  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.filter((r) => isProfileRuleId(r.id)).map((r) => r.id);

  const addRules = sites.map((domain, i) => buildProfileRule(domain, PROFILE_RULE_ID_BASE + i));

  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });

  const ownership = {};
  for (const rule of addRules) ownership[rule.id] = profileId;
  await writeOwnership(ownership);
}

/**
 * Remove every profile-owned rule and clear the ownership map.
 * Used when the active profile has no blocking sites, or no profile is active.
 *
 * @returns {Promise<void>}
 * @since 4.9.0
 */
export async function clearProfileBlocking() {
  try {
    const existing = await chrome.declarativeNetRequest.getDynamicRules();
    const removeRuleIds = existing.filter((r) => isProfileRuleId(r.id)).map((r) => r.id);
    if (removeRuleIds.length) {
      await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds });
    }
  } catch { /* DNR unavailable */ }
  await writeOwnership({});
}

/**
 * Read the mirrored active blocking config and apply or clear profile rules.
 * This is the SW entry point for `PROFILE_ACTIVATED`: it reads the mirror (not
 * the message payload) so the storage is the single source of truth.
 *
 * @returns {Promise<void>}
 * @since 4.9.0
 */
export async function syncProfileBlocking() {
  const active = await readActiveBlocking();
  if (active?.id) {
    await applyProfileBlocking(active.id, active);
  } else {
    await clearProfileBlocking();
  }
}

/**
 * Reconcile stale profile rules after a crash or SW restart.
 *
 * DNR dynamic rules persist across SW restarts, but a crash mid-apply can leave
 * rules whose ownership no longer matches the active profile (or a deleted
 * profile). This reads the mirrored active config and, only when it detects a
 * mismatch (stale ownership, missing rule, or leftover rules with no active
 * profile), fully re-applies via `applyProfileBlocking`/`clearProfileBlocking`.
 * On a clean state it performs no DNR writes.
 *
 * @returns {Promise<void>}
 * @since 4.9.0
 */
export async function reconcileProfileBlocking() {
  const active = await readActiveBlocking();
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const ownership = await readOwnership();

  const profileRules = existing.filter((r) => isProfileRuleId(r.id));
  const desiredSites = active ? normalizeSites(active.sites) : [];

  const ownerMismatch = profileRules.some((r) => ownership[r.id] !== active?.id);
  const present = new Set(
    profileRules.map((r) => urlFilterToDomain(r.condition?.urlFilter)).filter(Boolean),
  );
  const missingSite = desiredSites.some((s) => !present.has(s));
  const wrongCount = profileRules.length !== desiredSites.length;

  if (!ownerMismatch && !missingSite && !wrongCount) return; // clean state, no writes

  if (active?.id) {
    await applyProfileBlocking(active.id, { sites: desiredSites, mode: active.mode });
  } else {
    await clearProfileBlocking();
  }
}

/**
 * Answer "who blocked this domain and until when" for the blocked page.
 *
 * Profile blocks take precedence over manual blocks. `until` is null for a
 * profile block while `mode === 'while-active'` (blocked until the profile
 * switches). For `mode === 'until-schedule-ends'` the end of the active
 * schedule window is computed from the schedule mirror. Manual `until` comes
 * from the manual `blocked_sites` entry's `blockedUntil`.
 *
 * @param {string} domainOrUrl Domain or URL to check.
 * @returns {Promise<{ source: 'profile'|'manual'|null, profileId?: string, until?: number|null }>}
 * @since 4.9.0
 */
export async function getBlockSource(domainOrUrl) {
  const domain = extractDomain(domainOrUrl);
  if (!domain) return { source: null };

  // Profile first: the active profile's sites are the overlay.
  const active = await readActiveBlocking();
  if (active && normalizeSites(active.sites).includes(domain)) {
    const until =
      active.mode === 'until-schedule-ends' ? await profileScheduleEnd(active.id) : null;
    return { source: 'profile', profileId: active.id, until };
  }

  // Manual blocks: read the mirrored `blocked_sites` list written by siteBlocker.js.
  try {
    const result = await chrome.storage.local.get('blocked_sites');
    const entry = (result.blocked_sites ?? []).find((s) => s?.domain === domain);
    if (entry && (entry.infinite || entry.blockedUntil > Date.now())) {
      return { source: 'manual', until: entry.blockedUntil ?? null };
    }
    if (entry && isDailyLimitEntry(entry)) {
      // A daily-limit site is "blocked" once its rolling usage passes the cap.
      const state = await getDailyBlockState(entry);
      if (state.blocked) {
        return { source: 'manual', until: state.resetTs, daily: true };
      }
      return { source: null };
    }
  } catch { /* storage unavailable */ }

  return { source: null };
}
