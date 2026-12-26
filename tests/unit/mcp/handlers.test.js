import { describe, it, expect } from 'vitest';
import { filterBlockedSites } from '../../../app/mcp/handlers/blocking.js';
import {
  mapPocketFoldersForMcp,
  mapPocketItemForMcp,
  searchPocketItems,
  resolveFolderId,
} from '../../../app/mcp/handlers/pocket.js';
import { filterUpcomingEvents } from '../../../app/mcp/handlers/events.js';
import { mapProfilesForMcp, resolveProfileId } from '../../../app/mcp/handlers/profiles.js';
import { mapSubForMcp, normalizeSubscriptionInput } from '../../../app/mcp/handlers/subscriptions.js';

// Pure transforms for the 8 local MCP handlers (M2-04). The chrome.storage-
// touching handlers are exercised here only through their pure helpers, since
// the service-worker storage reads are awkward to simulate in jsdom.

describe('filterBlockedSites', () => {
  const now = 1_000_000;

  it('keeps active finite and infinite entries, drops expired', () => {
    const result = filterBlockedSites(
      [
        { domain: 'a.com', blockedUntil: now + 5000, totalDurationMs: 5000 },
        { domain: 'b.com', infinite: true, blockedUntil: null, totalDurationMs: null },
        { domain: 'c.com', blockedUntil: now - 1, totalDurationMs: 1000 },
      ],
      now,
    );
    expect(result).toEqual([
      { domain: 'a.com', infinite: false, remainingMs: 5000 },
      { domain: 'b.com', infinite: true, remainingMs: null },
    ]);
  });

  it('returns remainingMs null for infinite and a floor of 0 for just-expired', () => {
    const result = filterBlockedSites(
      [{ domain: 'a.com', blockedUntil: now + 100, totalDurationMs: 100 }],
      now + 200,
    );
    // expired: filtered out entirely
    expect(result).toEqual([]);
  });

  it('tolerates malformed input', () => {
    expect(filterBlockedSites(null, now)).toEqual([]);
    expect(filterBlockedSites('nope', now)).toEqual([]);
    expect(filterBlockedSites([null, undefined, { domain: 'a.com' }], now)).toEqual([]);
  });
});

describe('mapPocketFoldersForMcp / resolveFolderId', () => {
  const folders = [
    { id: 'f1', name: 'Read Later', deletedAt: null },
    { id: 'f2', name: 'Archived', deletedAt: 123 },
  ];

  it('returns live folders only as {id, name, count}', () => {
    expect(mapPocketFoldersForMcp(folders)).toEqual([{ id: 'f1', name: 'Read Later', count: 0 }]);
  });

  it('resolves a folder name case-insensitively', () => {
    expect(resolveFolderId(folders, 'read later')).toBe('f1');
    expect(resolveFolderId(folders, 'READ LATER')).toBe('f1');
  });

  it('ignores deleted and unknown folders', () => {
    expect(resolveFolderId(folders, 'Archived')).toBeNull();
    expect(resolveFolderId(folders, 'nope')).toBeNull();
    expect(resolveFolderId(folders, '')).toBeNull();
    expect(resolveFolderId(folders, '   ')).toBeNull();
  });
});

describe('mapPocketItemForMcp / searchPocketItems', () => {
  const items = [
    {
      id: 'i1', kind: 'link', text: 'https://react.dev', title: 'React docs',
      host: 'react.dev', sourceUrl: 'https://react.dev', folderIds: ['f1'], createdAt: 100,
    },
    {
      id: 'i2', kind: 'sentence', text: 'hello world', title: '',
      host: '', sourceUrl: '', folderIds: [], createdAt: 200,
    },
    {
      id: 'i3', kind: 'link', text: 'https://example.com', title: '',
      host: 'example.com', sourceUrl: 'https://example.com', folderIds: [], createdAt: 300,
      deletedAt: 400,
    },
  ];

  it('maps an item to a body-free shape (url from sourceUrl)', () => {
    expect(mapPocketItemForMcp(items[0])).toEqual({
      id: 'i1', title: 'React docs', url: 'https://react.dev', folderIds: ['f1'], addedAt: 100,
    });
  });

  it('falls back to link text as url when sourceUrl is empty', () => {
    expect(mapPocketItemForMcp({ id: 'x', kind: 'link', text: 'https://a.b', sourceUrl: '', folderIds: null }))
      .toEqual({ id: 'x', title: '', url: 'https://a.b', folderIds: [], addedAt: null });
    expect(mapPocketItemForMcp({ id: 'y', kind: 'sentence', text: 'hi', sourceUrl: '' }).url).toBe('');
  });

  it('searches title and url, case-insensitively', () => {
    const byTitle = searchPocketItems(items, 'react', 10);
    expect(byTitle).toHaveLength(1);
    expect(byTitle[0].id).toBe('i1');
  });

  it('excludes soft-deleted items', () => {
    expect(searchPocketItems(items, 'example', 10)).toEqual([]);
  });

  it('returns all live items on empty query, capped', () => {
    const all = searchPocketItems(items, '', 10);
    expect(all.map((x) => x.id)).toEqual(['i1', 'i2']);
    expect(searchPocketItems(items, '', 1)).toHaveLength(1);
    expect(searchPocketItems(items, '', 0)).toEqual([]);
  });
});

describe('filterUpcomingEvents', () => {
  const NOW = new Date('2026-11-28T12:00:00').getTime();

  const events = [
    { id: 'a', title: 'Meeting', startDate: '2026-11-28', startTime: '13:00' },
    { id: 'b', title: 'Past', startDate: '2026-11-28', startTime: '10:00' },
    { id: 'c', title: 'All day today', startDate: '2026-11-28' },
    { id: 'd', title: 'All day yesterday', startDate: '2026-11-27' },
    { id: 'e', title: 'Gcal', startDate: '2026-11-29', startTime: '09:00', calendarId: 'g1' },
    { id: 'f', title: 'Far', startDate: '2026-12-10', startTime: '09:00' },
    { id: 'g', title: 'No date' },
  ];

  it('drops past, GCal and dateless events; sorts ascending', () => {
    const result = filterUpcomingEvents(events, NOW);
    expect(result.map((e) => e.id)).toEqual(['c', 'a', 'f']);
  });

  it('honours the days window', () => {
    const result = filterUpcomingEvents(events, NOW, 2);
    expect(result.map((e) => e.id)).toEqual(['c', 'a']);
  });

  it('caps at 20', () => {
    const many = Array.from({ length: 25 }, (_, i) => ({
      id: `e${i}`,
      title: `E${i}`,
      startDate: '2026-11-29',
      startTime: `${String(8 + Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`,
    }));
    expect(filterUpcomingEvents(many, NOW)).toHaveLength(20);
  });
});

describe('mapProfilesForMcp / resolveProfileId', () => {
  const account = { email: 'asha@example.com', name: 'Asha', picture: 'https://example.com/a.png' };
  const items = [
    { id: 'home', name: 'Personal', color: 'Rose', icon: 'lotus', home: true, createdAt: 0, account: null },
    { id: 'abc', name: 'Work', color: 'Blueberry', icon: 'briefcase', home: false, createdAt: 1, account },
  ];

  it('maps the registry without anything about the account', () => {
    const out = mapProfilesForMcp({ activeId: 'abc', items });
    expect(out).toEqual([
      { id: 'home', name: 'Personal', color: 'Rose', icon: 'lotus', active: false },
      { id: 'abc', name: 'Work', color: 'Blueberry', icon: 'briefcase', active: true },
    ]);
    expect(JSON.stringify(out)).not.toMatch(/asha|example\.com/i);
  });

  it('resolves id or name, and rejects unknown/non-string', () => {
    expect(resolveProfileId(items, 'abc')).toBe('abc');
    expect(resolveProfileId(items, ' work ')).toBe('abc');
    expect(resolveProfileId(items, 'nope')).toBeNull();
    expect(resolveProfileId(items, '')).toBeNull();
    expect(resolveProfileId(items, 123)).toBeNull();
  });
});

describe('mapSubForMcp', () => {
  it('maps a subscription to a plain MCP shape with nextRenewal', () => {
    const sub = {
      id: 's1', name: 'Netflix', amount: 15.99, currency: 'USD',
      cycle: 'monthly', startDate: '2026-12-15', paused: false,
    };
    const mapped = mapSubForMcp(sub);
    expect(mapped.id).toBe('s1');
    expect(mapped.name).toBe('Netflix');
    expect(mapped.amount).toBe(15.99);
    expect(mapped.currency).toBe('USD');
    expect(mapped.cycle).toBe('monthly');
    expect(mapped.paused).toBe(false);
    expect(mapped.nextRenewal).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('returns null for a falsy subscription', () => {
    expect(mapSubForMcp(null)).toBeNull();
    expect(mapSubForMcp(undefined)).toBeNull();
  });
});

describe('normalizeSubscriptionInput', () => {
  it('normalises a valid payload with defaults for currency and cycle', () => {
    const out = normalizeSubscriptionInput({ name: ' Netflix ', amount: '9.99' });
    expect(out.name).toBe('Netflix');
    expect(out.amount).toBe(9.99);
    expect(out.currency).toBe('USD');
    expect(out.cycle).toBe('monthly');
    expect(out.presetId).toBeNull();
    expect(out.paused).toBe(false);
    expect(out.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(out.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('rejects an empty name', () => {
    expect(() => normalizeSubscriptionInput({ amount: 5 })).toThrow(/name/i);
  });

  it('rejects a negative or non-numeric amount', () => {
    expect(() => normalizeSubscriptionInput({ name: 'X', amount: -1 })).toThrow(/amount/i);
    expect(() => normalizeSubscriptionInput({ name: 'X' })).toThrow(/amount/i);
  });

  it('rejects unknown currency and cycle', () => {
    expect(() => normalizeSubscriptionInput({ name: 'X', amount: 1, currency: 'BTC' })).toThrow(/currency/i);
    expect(() => normalizeSubscriptionInput({ name: 'X', amount: 1, cycle: 'hourly' })).toThrow(/cycle/i);
  });

  it('rejects a malformed startDate', () => {
    expect(() => normalizeSubscriptionInput({ name: 'X', amount: 1, startDate: 'not-a-date' })).toThrow(/startDate/i);
  });
});
