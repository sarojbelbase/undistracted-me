/** The four ways to block a site: reading, saving, editing and undoing them. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyRule, endOf, fmtDuration, newRule, readSites, restore, ruleOf,
} from '../../../app/components/settings/blocked/rule';
import { getBlockedSites } from '../../../app/utilities/siteBlocker';

const NOW = new Date(2026, 5, 10, 14, 0, 0).getTime();
const MIN = 60_000;
const entry = (domain) => getBlockedSites().find((s) => s.domain === domain);
const lock = () => localStorage.setItem('undistracted_settings', JSON.stringify({ state: { strictBlocking: true } }));

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe('readSites', () => {
  it.each([
    ['youtube.com', ['youtube.com']],
    ['  https://www.YouTube.com/watch?v=1 ', ['youtube.com']],
    ['youtube', ['youtube.com']],
    ['a.com, b.co.uk  a.com', ['a.com', 'b.co.uk']],
    ['', []],
  ])('reads %j', (typed, sites) => {
    expect(readSites(typed)).toEqual({ sites, wrong: null });
  });

  it.each(['localhost', 'undistracted.me', 'chrome://settings', 'what?!', '10.0.0.1'])('refuses %s', (typed) => {
    expect(readSites(typed)).toEqual({ sites: [], wrong: typed });
  });
});

describe('a new rule', () => {
  it('proposes the end of the day, or the next morning when that is close', () => {
    expect(newRule(NOW)).toMatchObject({ kind: 'timed', minutes: 60, date: '2026-06-10', time: '17:00' });
    expect(newRule(NOW + 3 * 60 * MIN)).toMatchObject({ date: '2026-06-11', time: '09:00' });
  });

  it('knows when it ends', () => {
    const rule = newRule(NOW);
    expect(endOf(rule, NOW)).toBe(NOW + 60 * MIN);
    expect(endOf({ ...rule, kind: 'until' }, NOW)).toBe(NOW + 180 * MIN);
    expect(endOf({ ...rule, kind: 'daily' }, NOW)).toBeNull();
    expect(endOf({ ...rule, kind: 'until', date: '' }, NOW)).toBeNaN();
  });
});

describe('saving and editing', () => {
  it.each(['timed', 'until', 'daily', 'forever'])('%s comes back as it was saved', async (kind) => {
    const rule = { ...newRule(NOW), kind, limit: 45 };
    expect(await applyRule('a.com', rule, NOW)).toBe(true);
    const again = ruleOf(entry('a.com'), NOW);
    expect(again.kind).toBe(kind === 'timed' ? 'until' : kind);
    if (kind !== 'daily') return;
    expect(again.limit).toBe(45);
  });

  it('keeps a daily limit under a block that ends', async () => {
    await applyRule('a.com', { ...newRule(NOW), kind: 'daily', limit: 45 }, NOW);
    await applyRule('a.com', newRule(NOW), NOW);
    expect(entry('a.com')).toMatchObject({ dailyLimitMinutes: 45, blockedUntil: NOW + 60 * MIN });
    expect(ruleOf(entry('a.com'), NOW)).toMatchObject({ kind: 'until', time: '15:00', limit: 45 });
  });

  it('says when a locked list kept the longer block', async () => {
    await applyRule('a.com', { ...newRule(NOW), kind: 'forever' }, NOW);
    lock();
    expect(await applyRule('a.com', newRule(NOW), NOW)).toBe(false);
    expect(entry('a.com').infinite).toBe(true);
    expect(await applyRule('b.com', newRule(NOW), NOW)).toBe(true);
  });
});

describe('undo', () => {
  it.each([
    { domain: 'a.com', infinite: true, blockedUntil: null },
    { domain: 'a.com', infinite: false, blockedUntil: NOW + 7 * MIN },
    { domain: 'a.com', dailyLimitMinutes: 45 },
    { domain: 'a.com', dailyLimitMinutes: 45, infinite: false, blockedUntil: NOW + 7 * MIN },
  ])('brings back %j', async (removed) => {
    await restore(removed, NOW);
    expect(entry('a.com')).toMatchObject(removed);
  });
});

it('writes durations short', () => {
  expect([0, 45, 60, 134, 1440, 4560].map((m) => fmtDuration(m * MIN))).toEqual(['0m', '45m', '1h', '2h 14m', '1d', '3d 4h']);
});
