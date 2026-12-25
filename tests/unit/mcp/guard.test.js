import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  allowedTier,
  groupFor,
  groupEnabled,
  enforceRateLimit,
  enforceSizeCaps,
  wrapUntrusted,
} from '../../../app/mcp/guard.js';
import { TOOLS } from '../../../mcp/shared/tools.js';

describe('guard.allowedTier', () => {
  it('always allows read tools', () => {
    expect(allowedTier('read', false)).toBe(true);
    expect(allowedTier('read', true)).toBe(true);
  });

  it('allows write tools only when writes are on', () => {
    expect(allowedTier('write', false)).toBe(false);
    expect(allowedTier('write', true)).toBe(true);
  });
});

describe('guard.groupFor', () => {
  it('maps tools to their groups', () => {
    expect(groupFor('list_blocked_sites')).toBe('blocking');
    expect(groupFor('block_site')).toBe('blocking');
    expect(groupFor('list_pocket_folders')).toBe('pocket');
    expect(groupFor('search_pocket')).toBe('pocket');
    expect(groupFor('save_to_pocket')).toBe('pocket');
    expect(groupFor('list_upcoming_events')).toBe('events');
    expect(groupFor('list_profiles')).toBe('profiles');
    expect(groupFor('activate_profile')).toBe('profiles');
    expect(groupFor('list_subscriptions')).toBe('subscriptions');
    expect(groupFor('add_subscription')).toBe('subscriptions');
  });

  it('gives every local tool a group, so nothing runs with all switches off', () => {
    const loose = TOOLS.filter((t) => t.scope === 'local' && !groupFor(t.name)).map((t) => t.name);
    expect(loose).toEqual([]);
  });

  it('returns null for unknown tools', () => {
    expect(groupFor('nope')).toBeNull();
  });
});

describe('guard.groupEnabled', () => {
  it('allows a null group', () => {
    expect(groupEnabled(null, {})).toBe(true);
  });

  it('allows a group only when its flag is true', () => {
    expect(groupEnabled('pocket', { pocket: true })).toBe(true);
    expect(groupEnabled('pocket', { pocket: false })).toBe(false);
    expect(groupEnabled('pocket', {})).toBe(false);
    expect(groupEnabled('pocket', undefined)).toBe(false);
  });
});

describe('guard.enforceRateLimit', () => {
  const now = 1_000_000;

  it('allows the first 30 calls and rejects the 31st', () => {
    let state = null;
    for (let i = 1; i <= 30; i++) {
      const result = enforceRateLimit(state, now);
      expect(result.allowed).toBe(true);
      state = result.state;
    }
    const overflow = enforceRateLimit(state, now);
    expect(overflow.allowed).toBe(false);
    expect(overflow.state.count).toBe(31);
  });

  it('resets the window after windowMs elapses', () => {
    let state = null;
    for (let i = 0; i < 5; i++) state = enforceRateLimit(state, now).state;
    const later = enforceRateLimit(state, now + 60_000);
    expect(later.allowed).toBe(true);
    expect(later.state.count).toBe(1);
  });

  it('honours custom limit and windowMs overrides', () => {
    let state = null;
    for (let i = 0; i < 3; i++) {
      const result = enforceRateLimit(state, now, { limit: 3, windowMs: 1_000 });
      expect(result.allowed).toBe(true);
      state = result.state;
    }
    const overflow = enforceRateLimit(state, now, { limit: 3, windowMs: 1_000 });
    expect(overflow.allowed).toBe(false);
    const rolled = enforceRateLimit(state, now + 1_000, { limit: 3, windowMs: 1_000 });
    expect(rolled.allowed).toBe(true);
    expect(rolled.state.count).toBe(1);
  });
});

describe('guard.enforceSizeCaps', () => {
  it('returns null for acceptable args', () => {
    expect(enforceSizeCaps({ query: 'hello', limit: 5 })).toBeNull();
    expect(enforceSizeCaps({})).toBeNull();
    expect(enforceSizeCaps(null)).toBeNull();
    expect(enforceSizeCaps({ tags: ['a', 'b', 'c'] })).toBeNull();
  });

  it('rejects a string over the cap', () => {
    const error = enforceSizeCaps({ site: 'x'.repeat(1001) });
    expect(error).toBeTruthy();
    expect(error).toContain('too long');
  });

  it('rejects an array over the cap', () => {
    const error = enforceSizeCaps({ items: new Array(101).fill('x') });
    expect(error).toBeTruthy();
    expect(error).toContain('too many items');
  });

  it('names the tool in the error', () => {
    const error = enforceSizeCaps({ query: 'x'.repeat(1001) }, { name: 'search_pocket' });
    expect(error).toContain('search_pocket');
  });
});

describe('guard.wrapUntrusted', () => {
  it('caps arrays', () => {
    const out = wrapUntrusted([1, 2, 3, 4, 5], 3);
    expect(out).toEqual([1, 2, 3]);
  });

  it('truncates strings', () => {
    const long = 'x'.repeat(2000);
    const out = wrapUntrusted(long, 10);
    expect(out).toHaveLength(1000);
  });

  it('walks objects recursively', () => {
    const out = wrapUntrusted({ items: [1, 2, 3, 4], label: 'y'.repeat(1500) }, 2);
    expect(out.items).toEqual([1, 2]);
    expect(out.label).toHaveLength(1000);
  });

  it('walks deep nesting and caps every array level', () => {
    const deep = {
      level1: [
        { level2: [{ level3: 'z'.repeat(2000) }] },
        ['a', 'b', 'c', 'd'],
      ],
    };
    const out = wrapUntrusted(deep, 2);
    expect(out.level1).toHaveLength(2);
    expect(out.level1[0].level2).toHaveLength(1);
    expect(out.level1[0].level2[0].level3).toHaveLength(1000);
    expect(out.level1[1]).toEqual(['a', 'b']);
  });

  it('passes primitives through', () => {
    expect(wrapUntrusted(42, 5)).toBe(42);
    expect(wrapUntrusted(null, 5)).toBeNull();
    expect(wrapUntrusted(true, 5)).toBe(true);
  });
});
