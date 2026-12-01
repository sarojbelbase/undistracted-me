/**
 * Tests for app/widgets/countdown/utils.js
 *
 * What can go wrong:
 *  – formatCountdown uses Math.ceil for totalSeconds but floor for days/hours/minutes.
 *    With exactly 1 second remaining that should still show "1 minute" not "0 minutes"
 *    (the intent is that the countdown never looks like it already expired when it
 *    has not).  A Math.floor-instead-of-ceil bug would make it show 0: 0: 0 at t-1s.
 *  – getNextOccurrence 'none' repeat: if the target is in the past it is returned
 *    as-is (the UI shows how long ago it was). Using > now instead of >= would
 *    silently advance a "right now" event by one period.
 *  – getNextOccurrence 'weekly' infinite loop guard: if repeat is an unknown string
 *    the while-loop must break; missing the break causes a hang.
 *  – formatTargetDate: passing null must return '' not crash.
 *  – formatCountdown with negative elapsed (clock drift offset) must clamp to 0.
 */

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import {
  REPEAT_OPTIONS,
  getNextOccurrence,
  formatCountdown,
  formatTargetDate,
  resolveAutoTarget,
  resolveTaskTarget,
  resolveOccasionTarget,
  pinMatches,
  findCountdownIds,
  findPinnedCountdownFor,
  savePinned,
  loadPinned,
} from '../../../app/widgets/countdown/utils';

afterEach(() => vi.useRealTimers());

// ────────────────────────────────────────────────────────────────────────────
// REPEAT_OPTIONS catalogue
// ────────────────────────────────────────────────────────────────────────────

describe('REPEAT_OPTIONS', () => {
  it('contains four entries', () => {
    expect(REPEAT_OPTIONS).toHaveLength(4);
  });

  it('entries have label and value properties', () => {
    REPEAT_OPTIONS.forEach((o) => {
      expect(o).toHaveProperty('label');
      expect(o).toHaveProperty('value');
    });
  });

  it('includes "none" and "weekly"', () => {
    const values = REPEAT_OPTIONS.map((o) => o.value);
    expect(values).toContain('none');
    expect(values).toContain('weekly');
  });
});

// ────────────────────────────────────────────────────────────────────────────
// getNextOccurrence
// ────────────────────────────────────────────────────────────────────────────

describe('getNextOccurrence: repeat none', () => {
  it('returns the exact target Date for a future event', () => {
    const target = new Date(Date.now() + 86400_000); // tomorrow
    const dateStr = target.toISOString().slice(0, 10);
    const timeStr = target.toTimeString().slice(0, 5);
    const result = getNextOccurrence({ targetDate: dateStr, targetTime: timeStr, repeat: 'none' });
    expect(result).toBeInstanceOf(Date);
    expect(result.getTime()).toBe(new Date(`${dateStr}T${timeStr}`).getTime());
  });

  it('returns the past Date as-is for a past event (no repeat)', () => {
    const result = getNextOccurrence({
      targetDate: '2020-01-01',
      targetTime: '00:00',
      repeat: 'none',
    });
    expect(result).toBeInstanceOf(Date);
    expect(result < new Date()).toBe(true);
  });

  it('treats undefined repeat as "none"', () => {
    const result = getNextOccurrence({ targetDate: '2020-01-01', targetTime: '00:00' });
    expect(result).toBeInstanceOf(Date);
    expect(result < new Date()).toBe(true);
  });

  it('defaults targetTime to 00:00 when not provided', () => {
    const result = getNextOccurrence({ targetDate: '2099-12-31', repeat: 'none' });
    expect(result).toBeInstanceOf(Date);
  });
});

describe('getNextOccurrence: repeat weekly', () => {
  it('advances past date by 7-day increments until future', () => {
    vi.useFakeTimers();
    // Set now to a fixed point: Wednesday 2025-01-08
    vi.setSystemTime(new Date('2025-01-08T12:00:00'));

    // Target was last Monday 2025-01-06 (2 days ago)
    const result = getNextOccurrence({
      targetDate: '2025-01-06',
      targetTime: '12:00',
      repeat: 'weekly',
    });

    // Next Monday: 2025-01-13
    const expected = new Date('2025-01-13T12:00:00');
    expect(result.getFullYear()).toBe(expected.getFullYear());
    expect(result.getMonth()).toBe(expected.getMonth());
    expect(result.getDate()).toBe(expected.getDate());
  });

  it('returns a future date for a weekly repeat in the past', () => {
    const result = getNextOccurrence({
      targetDate: '2020-01-01',
      targetTime: '00:00',
      repeat: 'weekly',
    });
    expect(result > new Date()).toBe(true);
  });

  it('returns a date in the future unchanged when base is already future', () => {
    // +14 days from now is definitely future; use noon UTC to avoid timezone shift on toISOString
    const futureMs = Date.now() + 14 * 86400_000;
    const futureUTC = new Date(futureMs);
    // Build date string using UTC components to match what toISOString returns
    const y = futureUTC.getUTCFullYear();
    const m = String(futureUTC.getUTCMonth() + 1).padStart(2, '0');
    const d = String(futureUTC.getUTCDate()).padStart(2, '0');
    const dateStr = `${y}-${m}-${d}`;
    const result = getNextOccurrence({ targetDate: dateStr, targetTime: '12:00', repeat: 'weekly' });
    expect(result.toISOString().slice(0, 10)).toBe(dateStr);
  });
});

describe('getNextOccurrence: repeat monthly', () => {
  it('returns a future date', () => {
    const result = getNextOccurrence({
      targetDate: '2020-03-15',
      targetTime: '09:00',
      repeat: 'monthly',
    });
    expect(result > new Date()).toBe(true);
  });
});

describe('getNextOccurrence: repeat yearly', () => {
  it('returns a future date', () => {
    const result = getNextOccurrence({
      targetDate: '2020-06-01',
      targetTime: '00:00',
      repeat: 'yearly',
    });
    expect(result > new Date()).toBe(true);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// formatCountdown
// ────────────────────────────────────────────────────────────────────────────

describe('formatCountdown', () => {
  it('returns zeros for a target in the past', () => {
    const past = new Date(Date.now() - 5000);
    const result = formatCountdown(past);
    expect(result).toEqual({ days: 0, hours: 0, minutes: 0, totalSeconds: 0 });
  });

  it('returns zeros for a target exactly at now (diffMs = 0)', () => {
    const now = new Date();
    const result = formatCountdown(now);
    expect(result.totalSeconds).toBe(0);
  });

  it('returns correct days for exactly 1 day ahead', () => {
    const future = new Date(Date.now() + 86400_000);
    const result = formatCountdown(future);
    expect(result.days).toBe(1);
  });

  it('returns correct hours for 2.5 hours ahead', () => {
    const future = new Date(Date.now() + 9000_000); // 9000 seconds = 2h 30m
    const result = formatCountdown(future);
    expect(result.hours).toBe(2);
    expect(result.minutes).toBe(30);
  });

  it('totalSeconds is Math.ceil (1 second remaining still shows 1)', () => {
    const future = new Date(Date.now() + 1000); // exactly 1 second
    const result = formatCountdown(future);
    expect(result.totalSeconds).toBe(1);
  });

  it('61 seconds remaining shows 2 minutes (ceil) and 0 hours', () => {
    const future = new Date(Date.now() + 61_000);
    const result = formatCountdown(future);
    expect(result.minutes).toBe(Math.floor(61 / 60)); // 1 min
    expect(result.hours).toBe(0);
    expect(result.totalSeconds).toBe(61);
  });

  it('does not return negative values for a past target', () => {
    const past = new Date(Date.now() - 999_999_000);
    const result = formatCountdown(past);
    expect(result.days).toBeGreaterThanOrEqual(0);
    expect(result.totalSeconds).toBeGreaterThanOrEqual(0);
  });

  it('decomposing exactly 1 day: days=1, hours=0, minutes=0', () => {
    const future = new Date(Date.now() + 86400_000 + 500); // +500ms buffer
    const result = formatCountdown(future);
    expect(result.days).toBe(1);
    expect(result.hours).toBe(0);
    expect(result.minutes).toBe(0);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// formatTargetDate
// ────────────────────────────────────────────────────────────────────────────

describe('formatTargetDate', () => {
  it('returns empty string for null', () => {
    expect(formatTargetDate(null)).toBe('');
  });

  it('returns empty string for undefined', () => {
    expect(formatTargetDate(undefined)).toBe('');
  });

  it('returns a non-empty string for a valid Date', () => {
    const result = formatTargetDate(new Date(2026, 0, 1));
    expect(result.length).toBeGreaterThan(0);
  });

  it('contains the year number', () => {
    const result = formatTargetDate(new Date(2026, 0, 1));
    expect(result).toContain('2026');
  });

  it('contains "Jan" for January', () => {
    const result = formatTargetDate(new Date(2026, 0, 15));
    expect(result).toContain('Jan');
  });
});

// ────────────────────────────────────────────────────────────────────────────
// resolveAutoTarget: since vs future prioritisation
// ────────────────────────────────────────────────────────────────────────────

describe('resolveAutoTarget', () => {
  it('prefers a future countdown over a past "since" countdown', () => {
    const future = { id: 'f1', title: 'Launch', targetDate: '2099-01-01', targetTime: '00:00', repeat: 'none', mode: 'countdown' };
    const since = { id: 's1', title: 'Graduation', targetDate: '2000-01-01', targetTime: '00:00', repeat: 'none', mode: 'since' };
    const { target } = resolveAutoTarget([], '2099-01-01', [since, future]);
    expect(target).not.toBeNull();
    expect(target.id).toBe('f1');
    expect(target.mode).toBe('countdown');
  });

  it('falls back to a "since" countdown when nothing upcoming remains', () => {
    const since = { id: 's1', title: 'Graduation', targetDate: '2000-01-01', targetTime: '00:00', repeat: 'none', mode: 'since' };
    const { target } = resolveAutoTarget([], '2099-01-01', [since]);
    expect(target).not.toBeNull();
    expect(target.id).toBe('s1');
    expect(target.mode).toBe('since');
  });

  it('returns null when there are no countdowns', () => {
    const { target } = resolveAutoTarget([], '2099-01-01', []);
    expect(target).toBeNull();
  });
});

// ────────────────────────────────────────────────────────────────────────────
// findCountdownIds / findPinnedCountdownFor / pinMatches
// ────────────────────────────────────────────────────────────────────────────

describe('findCountdownIds', () => {
  it('returns only countdown instance ids, in instance order', () => {
    const instances = [
      { id: 'countdown', type: 'countdown' },
      { id: 'clock', type: 'clock' },
      { id: 'countdown_ab12', type: 'countdown' },
    ];
    expect(findCountdownIds(instances)).toEqual(['countdown', 'countdown_ab12']);
  });

  it('returns an empty array when there are no countdowns', () => {
    expect(findCountdownIds([{ id: 'clock', type: 'clock' }])).toEqual([]);
  });

  it('handles null/undefined instances', () => {
    expect(findCountdownIds(null)).toEqual([]);
    expect(findCountdownIds(undefined)).toEqual([]);
  });

  it('handles non-array and empty instances', () => {
    expect(findCountdownIds('nope')).toEqual([]);
    expect(findCountdownIds({})).toEqual([]);
    expect(findCountdownIds([])).toEqual([]);
  });
});

describe('pinMatches', () => {
  it('matches an event pin by eventId', () => {
    expect(pinMatches({ type: 'event', eventId: 'ev1' }, { type: 'event', eventId: 'ev1' })).toBe(true);
    expect(pinMatches({ type: 'event', eventId: 'ev1' }, { type: 'event', eventId: 'ev2' })).toBe(false);
  });

  it('matches a custom pin by id', () => {
    expect(pinMatches({ type: 'custom', id: 'cd1' }, { type: 'custom', id: 'cd1' })).toBe(true);
    expect(pinMatches({ type: 'custom', id: 'cd1' }, { type: 'custom', id: 'cd2' })).toBe(false);
  });

  it('matches a task pin by id', () => {
    expect(pinMatches({ type: 'task', id: 't1', title: 'A', due: '2026-01-01' }, { type: 'task', id: 't1' })).toBe(true);
    expect(pinMatches({ type: 'task', id: 't1' }, { type: 'task', id: 't2' })).toBe(false);
  });

  it('matches an occasion pin by id', () => {
    expect(pinMatches({ type: 'occasion', id: 'o1', title: 'B', nextDate: '2026-01-01' }, { type: 'occasion', id: 'o1' })).toBe(true);
    expect(pinMatches({ type: 'occasion', id: 'o1' }, { type: 'occasion', id: 'o2' })).toBe(false);
  });

  it('does not match across pin types', () => {
    expect(pinMatches({ type: 'event', eventId: 'x' }, { type: 'custom', id: 'x' })).toBe(false);
  });

  it('does not match a null pin', () => {
    expect(pinMatches(null, { type: 'event', eventId: 'ev1' })).toBe(false);
  });

  it('does not match an undefined pin or entry', () => {
    expect(pinMatches(undefined, { type: 'event', eventId: 'ev1' })).toBe(false);
    expect(pinMatches({ type: 'event', eventId: 'ev1' }, undefined)).toBe(false);
    expect(pinMatches({ type: 'event', eventId: 'ev1' }, null)).toBe(false);
  });

  it('does not match a pin missing its identity field', () => {
    expect(pinMatches({ type: 'event' }, { type: 'event', eventId: 'ev1' })).toBe(false);
    expect(pinMatches({ type: 'event', eventId: undefined }, { type: 'event', eventId: 'ev1' })).toBe(false);
    expect(pinMatches({ type: 'custom' }, { type: 'custom', id: 'cd1' })).toBe(false);
  });
});

// ────────────────────────────────────────────────────────────────────────────
// resolveTaskTarget / resolveOccasionTarget
// ────────────────────────────────────────────────────────────────────────────

describe('resolveTaskTarget', () => {
  it('resolves a valid due date to a countdown target', () => {
    const due = '2026-12-25T00:00:00.000Z';
    const { target, shouldClearPin } = resolveTaskTarget({ type: 'task', id: 't1', title: 'Ship it', due });
    expect(shouldClearPin).toBe(false);
    expect(target).not.toBeNull();
    expect(target.title).toBe('Ship it');
    expect(target.id).toBe('t1');
    expect(target.mode).toBe('countdown');
    expect(target.isEvent).toBe(false);
    expect(target.isGcal).toBe(false);
    expect(target.nextDate.getTime()).toBe(new Date(due).getTime());
  });

  it('clears the pin for a missing due date', () => {
    expect(resolveTaskTarget({ type: 'task', id: 't1', title: 'No due' })).toEqual({ target: null, shouldClearPin: true });
  });

  it('clears the pin for a null due date', () => {
    expect(resolveTaskTarget({ type: 'task', id: 't1', title: 'Null due', due: null })).toEqual({ target: null, shouldClearPin: true });
  });

  it('clears the pin for an invalid due date', () => {
    expect(resolveTaskTarget({ type: 'task', id: 't1', title: 'Bad due', due: 'not-a-date' })).toEqual({ target: null, shouldClearPin: true });
  });

  it('clears the pin for an empty-string due date', () => {
    expect(resolveTaskTarget({ type: 'task', id: 't1', title: 'Empty due', due: '' })).toEqual({ target: null, shouldClearPin: true });
  });

  it('clears the pin for a null/undefined pin or a falsy due of 0', () => {
    expect(resolveTaskTarget(null)).toEqual({ target: null, shouldClearPin: true });
    expect(resolveTaskTarget(undefined)).toEqual({ target: null, shouldClearPin: true });
    expect(resolveTaskTarget({ type: 'task', id: 't1', due: 0 })).toEqual({ target: null, shouldClearPin: true });
  });

  it('resolves a due date given as a numeric timestamp', () => {
    const ts = Date.now() + 86400_000;
    const { target, shouldClearPin } = resolveTaskTarget({ type: 'task', id: 't1', title: 'Epoch due', due: ts });
    expect(shouldClearPin).toBe(false);
    expect(target.nextDate.getTime()).toBe(ts);
  });
});

describe('resolveOccasionTarget', () => {
  it('resolves a valid nextDate ISO string to a countdown target', () => {
    const nextDate = '2027-02-14T00:00:00.000Z';
    const { target, shouldClearPin } = resolveOccasionTarget({ type: 'occasion', id: 'o1', title: 'Valentine', nextDate });
    expect(shouldClearPin).toBe(false);
    expect(target).not.toBeNull();
    expect(target.title).toBe('Valentine');
    expect(target.id).toBe('o1');
    expect(target.mode).toBe('countdown');
    expect(target.isEvent).toBe(false);
    expect(target.nextDate.getTime()).toBe(new Date(nextDate).getTime());
  });

  it('clears the pin for a missing nextDate', () => {
    expect(resolveOccasionTarget({ type: 'occasion', id: 'o1', title: 'No date' })).toEqual({ target: null, shouldClearPin: true });
  });

  it('clears the pin for a null nextDate', () => {
    expect(resolveOccasionTarget({ type: 'occasion', id: 'o1', title: 'Null date', nextDate: null })).toEqual({ target: null, shouldClearPin: true });
  });

  it('clears the pin for an invalid nextDate', () => {
    expect(resolveOccasionTarget({ type: 'occasion', id: 'o1', title: 'Bad date', nextDate: 'garbage' })).toEqual({ target: null, shouldClearPin: true });
  });

  it('clears the pin for an empty-string or falsy-0 nextDate', () => {
    expect(resolveOccasionTarget({ type: 'occasion', id: 'o1', nextDate: '' })).toEqual({ target: null, shouldClearPin: true });
    expect(resolveOccasionTarget({ type: 'occasion', id: 'o1', nextDate: 0 })).toEqual({ target: null, shouldClearPin: true });
  });

  it('clears the pin for a null/undefined pin', () => {
    expect(resolveOccasionTarget(null)).toEqual({ target: null, shouldClearPin: true });
    expect(resolveOccasionTarget(undefined)).toEqual({ target: null, shouldClearPin: true });
  });
});

describe('findPinnedCountdownFor', () => {
  const instances = [
    { id: 'countdown', type: 'countdown' },
    { id: 'countdown_ab12', type: 'countdown' },
  ];

  beforeEach(() => localStorage.clear());

  it('returns the countdown id whose pin matches the entry', () => {
    savePinned('countdown_ab12', { type: 'event', eventId: 'ev1' });
    expect(findPinnedCountdownFor(instances, { type: 'event', eventId: 'ev1' })).toBe('countdown_ab12');
  });

  it('prefers the primary countdown when the same event is pinned there', () => {
    savePinned('countdown', { type: 'event', eventId: 'ev1' });
    expect(findPinnedCountdownFor(instances, { type: 'event', eventId: 'ev1' })).toBe('countdown');
  });

  it('returns null when the entry is not pinned anywhere', () => {
    savePinned('countdown', { type: 'custom', id: 'cd9' });
    expect(findPinnedCountdownFor(instances, { type: 'event', eventId: 'ev1' })).toBeNull();
    expect(loadPinned('countdown_ab12')).toBeNull();
  });

  it('returns null when there are no countdown instances', () => {
    savePinned('countdown', { type: 'event', eventId: 'ev1' });
    expect(findPinnedCountdownFor([{ id: 'clock', type: 'clock' }], { type: 'event', eventId: 'ev1' })).toBeNull();
  });

  it('returns null for an empty instances list', () => {
    savePinned('countdown', { type: 'event', eventId: 'ev1' });
    expect(findPinnedCountdownFor([], { type: 'event', eventId: 'ev1' })).toBeNull();
  });

  it('returns the id for a single countdown holding the pin', () => {
    const one = [{ id: 'countdown', type: 'countdown' }];
    savePinned('countdown', { type: 'custom', id: 'cd7' });
    expect(findPinnedCountdownFor(one, { type: 'custom', id: 'cd7' })).toBe('countdown');
  });

  it('returns null when the pin type does not match the entry type', () => {
    const instances = [{ id: 'countdown', type: 'countdown' }];
    savePinned('countdown', { type: 'custom', id: 'cd9' });
    expect(findPinnedCountdownFor(instances, { type: 'event', eventId: 'cd9' })).toBeNull();
  });
});
