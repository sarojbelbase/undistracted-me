/**
 * Unit tests for app/utilities/siteBlocker.js
 *
 * Covers:
 *  - extractDomain: protocol stripping, www removal, never-block protocols/domains
 *  - blockSite / unblockSite round-trip: localStorage entry + declarativeNetRequest
 *    rule mapping (rule id 1000+, urlFilter `||domain/`)
 *  - unblocking one site keeps other blocks intact (regression guard for the
 *    UNBLOCK_SITE bug where unblock re-blocked instead of removing)
 *  - infinite blocks (-1) and timed blocks
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  extractDomain,
  blockSite,
  unblockSite,
  isBlocked,
  getBlockedSites,
  setDailyLimit,
  isDailyLimitEntry,
  clearBlockedSites,
  initSiteBlocker,
} from '../../../app/utilities/siteBlocker';

// ─── Chrome mock state ──────────────────────────────────────────────────────

let dnrRules;        // simulated declarativeNetRequest dynamic rules
let storageLocal;    // simulated chrome.storage.local

function stubChrome() {
  dnrRules = [];
  storageLocal = {};
  vi.stubGlobal('chrome', {
    runtime: {
      id: 'test-ext',
      getURL: (path) => `chrome-extension://test-ext${path}`,
    },
    storage: {
      local: {
        get: vi.fn(async () => ({ ...storageLocal })),
        set: vi.fn(async (obj) => { Object.assign(storageLocal, obj); }),
      },
    },
    declarativeNetRequest: {
      getDynamicRules: vi.fn(async () => [...dnrRules]),
      updateDynamicRules: vi.fn(async ({ removeRuleIds = [], addRules = [] }) => {
        const remove = new Set(removeRuleIds);
        dnrRules = dnrRules.filter((r) => !remove.has(r.id));
        for (const rule of addRules) {
          dnrRules = dnrRules.filter((r) => r.id !== rule.id);
          dnrRules.push(rule);
        }
      }),
    },
  });
}

beforeEach(() => {
  localStorage.clear();
  stubChrome();
});

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

// ─── extractDomain ─────────────────────────────────────────────────────────

describe('extractDomain', () => {
  it('strips protocol and www from a full URL', () => {
    expect(extractDomain('https://www.youtube.com/watch?v=abc')).toBe('youtube.com');
  });

  it('lowercases the hostname', () => {
    expect(extractDomain('HTTPS://Example.COM/Path')).toBe('example.com');
  });

  it('accepts a bare domain string', () => {
    expect(extractDomain('reddit.com')).toBe('reddit.com');
  });

  it('rejects never-block protocols', () => {
    expect(extractDomain('chrome://newtab/')).toBeNull();
    expect(extractDomain('chrome-extension://abc/index.html')).toBeNull();
    expect(extractDomain('file:///etc/hosts')).toBeNull();
  });

  it('rejects localhost / loopback', () => {
    expect(extractDomain('localhost')).toBeNull();
    expect(extractDomain('http://127.0.0.1:8080')).toBeNull();
  });

  it('returns null for empty / invalid input', () => {
    expect(extractDomain('')).toBeNull();
    expect(extractDomain(null)).toBeNull();
  });
});

// ─── block / unblock round-trip ────────────────────────────────────────────

describe('blockSite / unblockSite round-trip', () => {
  it('blockSite stores the entry and creates a matching DNR rule', async () => {
    const active = await blockSite('https://www.youtube.com/watch?v=abc', 30);

    expect(active).toHaveLength(1);
    expect(active[0].domain).toBe('youtube.com');
    expect(active[0].blockedUntil).toBeGreaterThan(Date.now());
    expect(isBlocked('youtube.com')).toBe(true);

    // DNR rule mapping: one rule, id 1000, urlFilter `||domain/`, main_frame only
    expect(dnrRules).toHaveLength(1);
    expect(dnrRules[0].id).toBe(1000);
    expect(dnrRules[0].condition.urlFilter).toBe('||youtube.com/');
    expect(dnrRules[0].condition.resourceTypes).toEqual(['main_frame']);
  });

  it('unblockSite removes the entry and the DNR rule', async () => {
    await blockSite('https://youtube.com', 30);
    expect(dnrRules).toHaveLength(1);

    const after = await unblockSite('youtube.com');

    expect(after).toHaveLength(0);
    expect(dnrRules).toHaveLength(0);
    expect(isBlocked('youtube.com')).toBe(false);
    expect(getBlockedSites()).toHaveLength(0);
  });

  it('unblocking one site keeps other blocks intact', async () => {
    await blockSite('youtube.com', 30);
    await blockSite('reddit.com', -1);
    expect(dnrRules).toHaveLength(2);

    await unblockSite('youtube.com');

    expect(dnrRules).toHaveLength(1);
    expect(dnrRules[0].condition.urlFilter).toBe('||reddit.com/');
    expect(isBlocked('youtube.com')).toBe(false);
    expect(isBlocked('reddit.com')).toBe(true);
  });

  it('blockSite with -1 marks an infinite block with no expiry', async () => {
    const active = await blockSite('reddit.com', -1);

    expect(active[0].infinite).toBe(true);
    expect(active[0].blockedUntil).toBeNull();
    expect(isBlocked('reddit.com')).toBe(true);
  });

  it('re-blocking an existing site updates rather than duplicating', async () => {
    await blockSite('youtube.com', 30);
    await blockSite('youtube.com', 60);

    expect(getBlockedSites()).toHaveLength(1);
    expect(dnrRules).toHaveLength(1);
  });
});

// ─── Daily time limit ──────────────────────────────────────────────────────

describe('setDailyLimit / isDailyLimitEntry', () => {
  it('setDailyLimit writes a daily entry with no manual DNR rule', async () => {
    const active = await setDailyLimit('twitter.com', 30);

    expect(active).toHaveLength(1);
    expect(active[0].domain).toBe('twitter.com');
    expect(active[0].dailyLimitMinutes).toBe(30);
    expect(active[0].dailyAnchor).toBeTypeOf('number');
    expect(isDailyLimitEntry(active[0])).toBe(true);

    // Daily entries are tracked by the service worker, not a manual DNR rule.
    expect(dnrRules).toHaveLength(0);

    // Still persists in the active list (it is a config, not a one-shot block).
    expect(getBlockedSites()).toHaveLength(1);
  });

  it('isDailyLimitEntry returns false for timed and infinite entries', async () => {
    await blockSite('youtube.com', 30);
    await blockSite('reddit.com', -1);

    const sites = getBlockedSites();
    expect(sites).toHaveLength(2);
    expect(sites.every((s) => !isDailyLimitEntry(s))).toBe(true);
  });

  it('unblockSite removes a daily entry', async () => {
    await setDailyLimit('twitter.com', 30);
    expect(getBlockedSites()).toHaveLength(1);

    await unblockSite('twitter.com');

    expect(getBlockedSites()).toHaveLength(0);
    expect(isBlocked('twitter.com')).toBe(false);
  });

  it('re-setting a daily limit replaces the existing entry rather than duplicating', async () => {
    await setDailyLimit('twitter.com', 30);
    await setDailyLimit('twitter.com', 60);

    const sites = getBlockedSites();
    expect(sites).toHaveLength(1);
    expect(sites[0].dailyLimitMinutes).toBe(60);
  });
});

// ─── Entries that overlap ──────────────────────────────────────────────────

const ruleFilters = () => dnrRules.map((r) => r.condition.urlFilter).sort();

describe('blocking a site that already has an entry', () => {
  it('blocks a site that also has a daily limit', async () => {
    await setDailyLimit('twitter.com', 30);
    const active = await blockSite('twitter.com', 30);

    expect(ruleFilters()).toEqual(['||twitter.com/']);
    expect(active[0].dailyLimitMinutes).toBe(30);
    expect(isBlocked('twitter.com')).toBe(true);
  });

  it('lets a timed block replace a forever block', async () => {
    await blockSite('reddit.com', -1);
    const active = await blockSite('reddit.com', 30);

    expect(active[0].infinite).toBe(false);
    expect(active[0].blockedUntil).toBeGreaterThan(Date.now());
    expect(storageLocal.blocked_sites[0].infinite).toBe(false);
  });
});

describe('strict blocking: adding a site again never weakens its block', () => {
  beforeEach(() => {
    localStorage.setItem('undistracted_settings', JSON.stringify({ state: { strictBlocking: true } }));
  });

  it('keeps a forever block when a daily limit is set on it', async () => {
    await blockSite('reddit.com', -1);
    const [site] = await setDailyLimit('reddit.com', 30);

    expect(site).toMatchObject({ infinite: true, dailyLimitMinutes: 30 });
    expect(ruleFilters()).toEqual(['||reddit.com/']);
    expect(storageLocal.blocked_sites[0].infinite).toBe(true);
  });

  it('keeps a running timed block when a daily limit is set on it', async () => {
    const [{ blockedUntil }] = await blockSite('youtube.com', 60);
    const [site] = await setDailyLimit('youtube.com', 30);

    expect(site).toMatchObject({ blockedUntil, dailyLimitMinutes: 30 });
    expect(ruleFilters()).toEqual(['||youtube.com/']);
  });

  it('does not let a short block replace a longer one', async () => {
    await blockSite('reddit.com', -1);
    const [, { blockedUntil }] = await blockSite('youtube.com', 60);
    await blockSite('reddit.com', 5);
    await blockSite('youtube.com', 5);

    const sites = getBlockedSites();
    expect(sites[0]).toMatchObject({ domain: 'reddit.com', infinite: true });
    expect(sites[1]).toMatchObject({ domain: 'youtube.com', blockedUntil });
  });

  it('keeps the time already used when a daily limit is set again', async () => {
    await setDailyLimit('reddit.com', 30);
    storageLocal.um_daily_usage = { 'reddit.com': { anchorTs: Date.now(), usedMs: 30 * 60_000 } };

    await setDailyLimit('reddit.com', 15);

    expect(storageLocal.um_daily_usage['reddit.com'].usedMs).toBe(30 * 60_000);
    expect(getBlockedSites()[0].dailyLimitMinutes).toBe(15);
  });

  it('does not let a daily limit be raised', async () => {
    await setDailyLimit('reddit.com', 30);
    const [site] = await setDailyLimit('reddit.com', 120);
    expect(site.dailyLimitMinutes).toBe(30);
  });

  it('still lets a block be made longer', async () => {
    await blockSite('youtube.com', 5);
    const [site] = await blockSite('youtube.com', -1);
    expect(site.infinite).toBe(true);
  });
});

describe('blocking from the service worker', () => {
  it('never shortens a running block, strict or not', async () => {
    storageLocal.blocked_sites = [{ domain: 'reddit.com', infinite: true, blockedUntil: null }];
    chrome.runtime.sendMessage = vi.fn(async () => {});
    const pageStorage = globalThis.localStorage;
    vi.stubGlobal('localStorage', undefined);

    try {
      await blockSite('reddit.com', 30, { counted: true });
    } finally {
      vi.stubGlobal('localStorage', pageStorage);
    }

    expect(storageLocal.blocked_sites).toEqual([{ domain: 'reddit.com', infinite: true, blockedUntil: null }]);
  });
});

describe('clearBlockedSites', () => {
  it('also clears what the service worker reads', async () => {
    await setDailyLimit('twitter.com', 30);
    await blockSite('reddit.com', -1);
    storageLocal.um_daily_usage = { 'twitter.com': { anchorTs: 1, usedMs: 5 } };

    await clearBlockedSites();

    expect(getBlockedSites()).toEqual([]);
    expect(dnrRules).toEqual([]);
    expect(storageLocal.blocked_sites).toEqual([]);
    expect(storageLocal.um_daily_usage).toEqual({});
  });
});

describe('initSiteBlocker', () => {
  it('adopts a block the service worker added to a site the page already lists', async () => {
    await setDailyLimit('twitter.com', 30);
    const blockedUntil = Date.now() + 30 * 60 * 1000;
    storageLocal.blocked_sites = [{ ...storageLocal.blocked_sites[0], infinite: false, blockedUntil }];

    await initSiteBlocker();

    expect(getBlockedSites()[0]).toMatchObject({ dailyLimitMinutes: 30, blockedUntil });
    expect(ruleFilters()).toEqual(['||twitter.com/']);
  });

  it('writes page-only entries back to the mirror', async () => {
    const entry = { domain: 'reddit.com', infinite: true, blockedUntil: null };
    localStorage.setItem('blocked_sites', JSON.stringify([entry]));

    await initSiteBlocker();

    expect(storageLocal.blocked_sites).toEqual([entry]);
  });

  it('copes with two tabs starting at once', async () => {
    localStorage.setItem('blocked_sites', JSON.stringify([{ domain: 'reddit.com', infinite: true }]));
    // Chrome refuses a rule id that is already taken.
    chrome.declarativeNetRequest.updateDynamicRules.mockImplementation(async ({ removeRuleIds = [], addRules = [] }) => {
      const kept = dnrRules.filter((r) => !removeRuleIds.includes(r.id));
      if (addRules.some((a) => kept.some((r) => r.id === a.id))) throw new Error('duplicate rule id');
      dnrRules = [...kept, ...addRules];
    });
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});

    await Promise.all([initSiteBlocker(), initSiteBlocker()]);

    expect(errors).not.toHaveBeenCalled();
    expect(ruleFilters()).toEqual(['||reddit.com/']);
    errors.mockRestore();
  });
});
