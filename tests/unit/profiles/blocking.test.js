/**
 * Unit tests for app/profiles/blocking.js
 *
 * Covers:
 *  - profile rule id range [2000, 2999] never collides with manual [1000, 1999]
 *  - applyProfileBlocking: adds contiguous rules from 2000, leaves manual rules
 *  - switching profile A -> B removes A's rules and adds B's
 *  - clearProfileBlocking removes profile rules, keeps manual rules
 *  - syncProfileBlocking reads the mirror and applies / clears
 *  - reconcileProfileBlocking: no-op on clean state, re-applies on stale state
 *  - getBlockSource: profile wins over manual, until semantics
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  PROFILE_RULE_ID_BASE,
  PROFILE_RULE_ID_END,
  isProfileRuleId,
  applyProfileBlocking,
  clearProfileBlocking,
  syncProfileBlocking,
  reconcileProfileBlocking,
  getBlockSource,
} from '../../../app/profiles/blocking';
import { RULE_ID_BASE, RULE_ID_END } from '../../../app/utilities/siteBlocker';

// ─── Chrome mock state ──────────────────────────────────────────────────────

let dnrRules;       // simulated declarativeNetRequest dynamic rules
let storageLocal;   // simulated chrome.storage.local
let updateCalls;    // recorded updateDynamicRules invocations

function stubChrome() {
  dnrRules = [];
  storageLocal = {};
  updateCalls = [];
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
      updateDynamicRules: vi.fn(async (args) => {
        updateCalls.push(args);
        const remove = new Set(args.removeRuleIds ?? []);
        dnrRules = dnrRules.filter((r) => !remove.has(r.id));
        for (const rule of args.addRules ?? []) {
          dnrRules = dnrRules.filter((r) => r.id !== rule.id);
          dnrRules.push(rule);
        }
      }),
    },
  });
}

/** A minimal manual block rule (id 1000) to prove profile rules never touch it. */
function manualRule(domain = 'manual.com', id = RULE_ID_BASE) {
  return {
    id,
    priority: 1,
    action: { type: 'redirect', redirect: { url: `chrome-extension://test-ext/entries/blocked.html?d=${domain}` } },
    condition: { urlFilter: `||${domain}/`, resourceTypes: ['main_frame'] },
  };
}

/** Seed the active profile blocking mirror. */
function seedMirror(id, sites) {
  storageLocal.um_profile_active_blocking = { id, sites, mode: 'while-active' };
}

beforeEach(() => {
  stubChrome();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ─── Rule id range ──────────────────────────────────────────────────────────

describe('rule id range', () => {
  it('never collides with the manual range', () => {
    expect(PROFILE_RULE_ID_BASE).toBe(2000);
    expect(PROFILE_RULE_ID_END).toBe(2999);
    expect(RULE_ID_BASE).toBe(1000);
    expect(RULE_ID_END).toBe(1999);
    // Manual range ends before the profile range begins.
    expect(RULE_ID_END).toBeLessThan(PROFILE_RULE_ID_BASE);
  });

  it('isProfileRuleId only accepts profile ids', () => {
    expect(isProfileRuleId(1999)).toBe(false);
    expect(isProfileRuleId(2000)).toBe(true);
    expect(isProfileRuleId(2999)).toBe(true);
    expect(isProfileRuleId(3000)).toBe(false);
    expect(isProfileRuleId(1000)).toBe(false);
  });
});

// ─── applyProfileBlocking ───────────────────────────────────────────────────

describe('applyProfileBlocking', () => {
  it('adds contiguous rules from 2000 and leaves manual rules untouched', async () => {
    dnrRules.push(manualRule());

    await applyProfileBlocking('work', { sites: ['youtube.com', 'reddit.com'], mode: 'while-active' });

    const profileRules = dnrRules.filter((r) => r.id >= 2000).sort((a, b) => a.id - b.id);
    expect(profileRules).toHaveLength(2);
    expect(profileRules[0].id).toBe(2000);
    expect(profileRules[0].condition.urlFilter).toBe('||youtube.com/');
    expect(profileRules[1].id).toBe(2001);
    expect(profileRules[1].condition.urlFilter).toBe('||reddit.com/');

    // Manual rule survives.
    expect(dnrRules.some((r) => r.id === 1000)).toBe(true);

    // Ownership map recorded.
    expect(storageLocal.um_profile_rules).toEqual({ 2000: 'work', 2001: 'work' });
  });

  it('normalizes and dedupes sites, strips www', async () => {
    await applyProfileBlocking('work', {
      sites: ['https://www.youtube.com/watch', 'youtube.com', '  reddit.com  '],
      mode: 'while-active',
    });

    const profileRules = dnrRules.filter((r) => r.id >= 2000);
    expect(profileRules).toHaveLength(2);
    expect(profileRules.map((r) => r.condition.urlFilter).sort())
      .toEqual(['||reddit.com/', '||youtube.com/']);
  });

  it('switching profile A to B removes A rules and adds B rules', async () => {
    dnrRules.push(manualRule());
    await applyProfileBlocking('work', { sites: ['youtube.com'], mode: 'while-active' });
    expect(dnrRules.filter((r) => r.id >= 2000)).toHaveLength(1);

    await applyProfileBlocking('focus', { sites: ['twitter.com', 'instagram.com'], mode: 'while-active' });

    const profileRules = dnrRules.filter((r) => r.id >= 2000).sort((a, b) => a.id - b.id);
    expect(profileRules).toHaveLength(2);
    expect(profileRules.map((r) => r.condition.urlFilter).sort())
      .toEqual(['||instagram.com/', '||twitter.com/']);
    expect(profileRules[0].id).toBe(2000);
    expect(profileRules[1].id).toBe(2001);

    // Manual rule still intact.
    expect(dnrRules.some((r) => r.id === 1000)).toBe(true);
    expect(storageLocal.um_profile_rules).toEqual({ 2000: 'focus', 2001: 'focus' });
  });

  it('removes stale profile rules when the new set is empty', async () => {
    await applyProfileBlocking('work', { sites: ['youtube.com'], mode: 'while-active' });
    await applyProfileBlocking('work', { sites: [], mode: 'while-active' });

    expect(dnrRules.filter((r) => r.id >= 2000)).toHaveLength(0);
    expect(storageLocal.um_profile_rules).toEqual({});
  });
});

// ─── clearProfileBlocking ───────────────────────────────────────────────────

describe('clearProfileBlocking', () => {
  it('removes profile rules and keeps manual rules', async () => {
    dnrRules.push(manualRule());
    await applyProfileBlocking('work', { sites: ['youtube.com'], mode: 'while-active' });

    await clearProfileBlocking();

    expect(dnrRules.filter((r) => r.id >= 2000)).toHaveLength(0);
    expect(dnrRules.some((r) => r.id === 1000)).toBe(true);
    expect(storageLocal.um_profile_rules).toEqual({});
  });
});

// ─── syncProfileBlocking ────────────────────────────────────────────────────

describe('syncProfileBlocking', () => {
  it('applies when a mirror exists', async () => {
    seedMirror('work', ['youtube.com']);
    await syncProfileBlocking();

    expect(dnrRules.filter((r) => r.id >= 2000)).toHaveLength(1);
    expect(dnrRules.find((r) => r.id >= 2000).condition.urlFilter).toBe('||youtube.com/');
  });

  it('clears when no mirror exists', async () => {
    await applyProfileBlocking('work', { sites: ['youtube.com'], mode: 'while-active' });
    await syncProfileBlocking();

    expect(dnrRules.filter((r) => r.id >= 2000)).toHaveLength(0);
  });
});

// ─── reconcileProfileBlocking ───────────────────────────────────────────────

describe('reconcileProfileBlocking', () => {
  it('is a no-op (no DNR writes) on a clean state', async () => {
    seedMirror('work', ['youtube.com']);
    await applyProfileBlocking('work', { sites: ['youtube.com'], mode: 'while-active' });
    updateCalls.length = 0; // reset after the setup apply

    await reconcileProfileBlocking();

    expect(updateCalls).toHaveLength(0);
  });

  it('re-applies when ownership is stale', async () => {
    seedMirror('work', ['youtube.com']);
    dnrRules.push({
      ...manualRule('youtube.com', 2000),
      id: 2000,
    });
    storageLocal.um_profile_rules = { 2000: 'other-profile' };

    await reconcileProfileBlocking();

    expect(storageLocal.um_profile_rules).toEqual({ 2000: 'work' });
    expect(updateCalls.length).toBeGreaterThan(0);
  });

  it('clears leftover rules when no profile is active', async () => {
    dnrRules.push(manualRule('stale.com', 2000));
    storageLocal.um_profile_rules = { 2000: 'gone' };

    await reconcileProfileBlocking();

    expect(dnrRules.filter((r) => r.id >= 2000)).toHaveLength(0);
    expect(storageLocal.um_profile_rules).toEqual({});
  });

  it('re-applies when a desired site is missing', async () => {
    seedMirror('work', ['youtube.com', 'reddit.com']);
    dnrRules.push(manualRule('youtube.com', 2000));
    storageLocal.um_profile_rules = { 2000: 'work' };

    await reconcileProfileBlocking();

    expect(dnrRules.filter((r) => r.id >= 2000)).toHaveLength(2);
  });
});

// ─── getBlockSource ─────────────────────────────────────────────────────────

describe('getBlockSource', () => {
  it('returns profile source with null until', async () => {
    seedMirror('work', ['youtube.com']);
    await expect(getBlockSource('https://www.youtube.com/watch?v=1')).resolves.toEqual({
      source: 'profile',
      profileId: 'work',
      until: null,
    });
  });

  it('returns manual source with the entry blockedUntil', async () => {
    const until = Date.now() + 60_000;
    storageLocal.blocked_sites = [{ domain: 'reddit.com', blockedUntil: until }];

    await expect(getBlockSource('reddit.com')).resolves.toEqual({
      source: 'manual',
      until,
    });
  });

  it('prefers profile over manual when both block a domain', async () => {
    seedMirror('work', ['youtube.com']);
    storageLocal.blocked_sites = [{ domain: 'youtube.com', blockedUntil: Date.now() + 60_000 }];

    await expect(getBlockSource('youtube.com')).resolves.toEqual({
      source: 'profile',
      profileId: 'work',
      until: null,
    });
  });

  it('returns null source for an unblocked domain', async () => {
    await expect(getBlockSource('example.com')).resolves.toEqual({ source: null });
  });
});
