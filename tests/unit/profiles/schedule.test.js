/**
 * Unit tests for app/profiles/schedule.js
 *
 * Covers:
 *  - timeInRange: normal window, overnight window, empty (start === end), null
 *    bounds, malformed times, half-open end
 *  - isInSchedule: day-of-week membership, disabled schedule, null bounds,
 *    empty window, overnight start day + following morning
 *  - scheduleWindowEnd: in-window end, overnight next-day end, not-in-window null
 *  - nextScheduleBoundary: next start, next end, overnight end on the next day,
 *    midnight rollover, no-schedules null, earliest across profiles
 *  - evaluateSchedule: priority by order, hold respected, hold expired, no match
 *    returns null (not Default)
 *  - endOfToday: next local midnight, strictly future, month boundary
 *
 * Dates are constructed explicitly in local time (no fake timers), so the tests
 * are timezone independent: 2026-11-29 is a Sunday, 2026-11-30 a Monday,
 * 2026-12-01 a Tuesday.
 */

import { describe, it, expect } from 'vitest';
import {
  timeInRange,
  isInSchedule,
  scheduleWindowEnd,
  nextScheduleBoundary,
  evaluateSchedule,
  resolveScheduleTarget,
  shouldPromptScheduleEnd,
  endOfToday,
} from '../../../app/profiles/schedule';

/** Local-time Date: November = 10, December = 11 (months are 0-indexed). */
function dt(month, day, hour, minute = 0) {
  return new Date(2026, month, day, hour, minute, 0, 0);
}

/** A minimal normalized schedule object. */
function schedule(overrides = {}) {
  return { enabled: true, days: [], start: null, end: null, ...overrides };
}

/** A minimal profile for evaluateSchedule / nextScheduleBoundary. */
function profile(id, order, sched) {
  return { id, order, schedule: sched };
}

describe('timeInRange', () => {
  it('is true inside a normal window', () => {
    expect(timeInRange('09:00', '17:00', dt(10, 30, 10, 0))).toBe(true);
    expect(timeInRange('09:00', '17:00', dt(10, 30, 9, 0))).toBe(true);
  });

  it('is false before start and at the half-open end', () => {
    expect(timeInRange('09:00', '17:00', dt(10, 30, 8, 59))).toBe(false);
    expect(timeInRange('09:00', '17:00', dt(10, 30, 17, 0))).toBe(false);
  });

  it('handles an overnight window crossing midnight', () => {
    expect(timeInRange('22:00', '06:00', dt(10, 30, 23, 0))).toBe(true);
    expect(timeInRange('22:00', '06:00', dt(11, 1, 3, 0))).toBe(true);
    expect(timeInRange('22:00', '06:00', dt(10, 30, 12, 0))).toBe(false);
    expect(timeInRange('22:00', '06:00', dt(10, 30, 21, 59))).toBe(false);
  });

  it('treats start === end as an empty window', () => {
    expect(timeInRange('09:00', '09:00', dt(10, 30, 9, 0))).toBe(false);
  });

  it('returns false for null bounds', () => {
    expect(timeInRange(null, '17:00', dt(10, 30, 10, 0))).toBe(false);
    expect(timeInRange('09:00', null, dt(10, 30, 10, 0))).toBe(false);
    expect(timeInRange(null, null, dt(10, 30, 10, 0))).toBe(false);
  });

  it('returns false for malformed or out-of-range times', () => {
    expect(timeInRange('9am', '17:00', dt(10, 30, 10, 0))).toBe(false);
    expect(timeInRange('25:00', '17:00', dt(10, 30, 10, 0))).toBe(false);
    expect(timeInRange('09:00', '12:60', dt(10, 30, 10, 0))).toBe(false);
  });
});

describe('isInSchedule', () => {
  it('is active on a matching day inside a normal window', () => {
    const sched = schedule({ days: [1], start: '09:00', end: '17:00' });
    expect(isInSchedule(sched, dt(10, 30, 10, 0))).toBe(true); // Monday
  });

  it('ignores a day not in schedule.days even when the time matches', () => {
    const sched = schedule({ days: [1], start: '09:00', end: '17:00' });
    expect(isInSchedule(sched, dt(11, 1, 10, 0))).toBe(false); // Tuesday
  });

  it('is inactive before start and at the end of a normal window', () => {
    const sched = schedule({ days: [1], start: '09:00', end: '17:00' });
    expect(isInSchedule(sched, dt(10, 30, 8, 59))).toBe(false);
    expect(isInSchedule(sched, dt(10, 30, 17, 0))).toBe(false);
  });

  it('is active overnight on the start day and the following morning', () => {
    const sched = schedule({ days: [1], start: '22:00', end: '06:00' });
    expect(isInSchedule(sched, dt(10, 30, 23, 0))).toBe(true); // Monday evening
    expect(isInSchedule(sched, dt(11, 1, 3, 0))).toBe(true); // Tuesday morning
  });

  it('is inactive overnight outside the window', () => {
    const sched = schedule({ days: [1], start: '22:00', end: '06:00' });
    expect(isInSchedule(sched, dt(10, 30, 12, 0))).toBe(false); // Monday noon
    expect(isInSchedule(sched, dt(11, 1, 7, 0))).toBe(false); // Tuesday after end
    expect(isInSchedule(sched, dt(10, 30, 21, 59))).toBe(false); // before start
  });

  it('is false when the schedule is disabled', () => {
    const sched = schedule({ enabled: false, days: [1], start: '09:00', end: '17:00' });
    expect(isInSchedule(sched, dt(10, 30, 10, 0))).toBe(false);
  });

  it('is false with null start or end', () => {
    expect(isInSchedule(schedule({ days: [1], start: null, end: '17:00' }), dt(10, 30, 10, 0))).toBe(false);
    expect(isInSchedule(schedule({ days: [1], start: '09:00', end: null }), dt(10, 30, 10, 0))).toBe(false);
  });

  it('is false for an empty (start === end) window', () => {
    const sched = schedule({ days: [1], start: '09:00', end: '09:00' });
    expect(isInSchedule(sched, dt(10, 30, 9, 0))).toBe(false);
  });
});

describe('scheduleWindowEnd', () => {
  it('returns the end of the day for a normal in-window instant', () => {
    const sched = schedule({ days: [1], start: '09:00', end: '17:00' });
    expect(scheduleWindowEnd(sched, dt(10, 30, 10, 0))).toBe(dt(10, 30, 17, 0).getTime());
  });

  it('returns the next calendar day for an overnight start-day instant', () => {
    const sched = schedule({ days: [1], start: '22:00', end: '06:00' });
    expect(scheduleWindowEnd(sched, dt(10, 30, 23, 0))).toBe(dt(11, 1, 6, 0).getTime());
  });

  it('returns the current day for an overnight morning tail', () => {
    const sched = schedule({ days: [1], start: '22:00', end: '06:00' });
    expect(scheduleWindowEnd(sched, dt(11, 1, 3, 0))).toBe(dt(11, 1, 6, 0).getTime());
  });

  it('returns null when not inside any window', () => {
    const sched = schedule({ days: [1], start: '09:00', end: '17:00' });
    expect(scheduleWindowEnd(sched, dt(10, 30, 8, 0))).toBeNull();
    expect(scheduleWindowEnd(sched, dt(10, 30, 18, 0))).toBeNull();
    expect(scheduleWindowEnd(sched, dt(11, 1, 10, 0))).toBeNull(); // wrong day
  });

  it('returns null for a disabled schedule', () => {
    const sched = schedule({ enabled: false, days: [1], start: '09:00', end: '17:00' });
    expect(scheduleWindowEnd(sched, dt(10, 30, 10, 0))).toBeNull();
  });
});

describe('nextScheduleBoundary', () => {
  it('returns the next start when before the window', () => {
    const profiles = [profile('work', 1, schedule({ days: [1], start: '09:00', end: '17:00' }))];
    expect(nextScheduleBoundary(profiles, dt(10, 29, 12, 0))).toBe(dt(10, 30, 9, 0).getTime());
  });

  it('returns the next end when inside the window', () => {
    const profiles = [profile('work', 1, schedule({ days: [1], start: '09:00', end: '17:00' }))];
    expect(nextScheduleBoundary(profiles, dt(10, 30, 10, 0))).toBe(dt(10, 30, 17, 0).getTime());
  });

  it('returns the next-day end for an overnight window', () => {
    const profiles = [profile('night', 1, schedule({ days: [1], start: '22:00', end: '06:00' }))];
    expect(nextScheduleBoundary(profiles, dt(10, 30, 23, 0))).toBe(dt(11, 1, 6, 0).getTime());
  });

  it('handles a midnight rollover boundary (end just after midnight)', () => {
    const profiles = [profile('late', 1, schedule({ days: [5], start: '23:00', end: '00:30' }))];
    // Friday 23:30 -> boundary is Saturday 00:30.
    expect(nextScheduleBoundary(profiles, dt(11, 4, 23, 30))).toBe(dt(11, 5, 0, 30).getTime());
  });

  it('is strictly future: an instant exactly at a boundary skips it', () => {
    const profiles = [profile('work', 1, schedule({ days: [1], start: '09:00', end: '17:00' }))];
    // Monday 09:00 exactly -> the start is not "future", so the next is the end.
    expect(nextScheduleBoundary(profiles, dt(10, 30, 9, 0))).toBe(dt(10, 30, 17, 0).getTime());
  });

  it('returns null when no profile has an enabled schedule', () => {
    const profiles = [
      profile('a', 1, schedule({ enabled: false, days: [1], start: '09:00', end: '17:00' })),
      profile('b', 2, schedule({ enabled: true, days: [], start: '09:00', end: '17:00' })),
    ];
    expect(nextScheduleBoundary(profiles, dt(10, 30, 10, 0))).toBeNull();
  });

  it('returns the earliest boundary across multiple profiles', () => {
    const profiles = [
      profile('early', 1, schedule({ days: [1], start: '10:00', end: '11:00' })),
      profile('late', 2, schedule({ days: [1], start: '09:30', end: '10:30' })),
    ];
    // Monday 09:00 -> both starts are future; the earlier is 09:30.
    expect(nextScheduleBoundary(profiles, dt(10, 30, 9, 0))).toBe(dt(10, 30, 9, 30).getTime());
  });
});

describe('evaluateSchedule', () => {
  it('respects a future hold', () => {
    const profiles = [profile('work', 1, schedule({ days: [1], start: '09:00', end: '17:00' }))];
    const hold = dt(10, 30, 23, 59).getTime();
    expect(evaluateSchedule(profiles, dt(10, 30, 10, 0), hold)).toEqual({
      winnerId: null,
      held: true,
      reason: 'hold',
    });
  });

  it('ignores an expired hold', () => {
    const profiles = [profile('work', 1, schedule({ days: [1], start: '09:00', end: '17:00' }))];
    const hold = dt(10, 30, 9, 0).getTime();
    expect(evaluateSchedule(profiles, dt(10, 30, 10, 0), hold)).toEqual({
      winnerId: 'work',
      held: false,
      reason: 'schedule',
    });
  });

  it('picks the smallest order among overlapping schedules', () => {
    const profiles = [
      profile('later', 5, schedule({ days: [1], start: '09:00', end: '17:00' })),
      profile('first', 2, schedule({ days: [1], start: '10:00', end: '16:00' })),
    ];
    expect(evaluateSchedule(profiles, dt(10, 30, 12, 0))).toEqual({
      winnerId: 'first',
      held: false,
      reason: 'schedule',
    });
  });

  it('returns none (null winner, not Default) when nothing matches', () => {
    const profiles = [profile('work', 1, schedule({ days: [1], start: '09:00', end: '17:00' }))];
    expect(evaluateSchedule(profiles, dt(11, 1, 10, 0))).toEqual({
      winnerId: null,
      held: false,
      reason: 'none',
    });
  });

  it('returns none when no schedule is enabled', () => {
    const profiles = [profile('work', 1, schedule({ enabled: false, days: [1], start: '09:00', end: '17:00' }))];
    expect(evaluateSchedule(profiles, dt(10, 30, 10, 0))).toEqual({
      winnerId: null,
      held: false,
      reason: 'none',
    });
  });
});

describe('resolveScheduleTarget', () => {
  const DEFAULT_ID = 'default';

  it('returns the winner and reports a change when it differs from current', () => {
    expect(
      resolveScheduleTarget(
        { winnerId: 'work', held: false },
        DEFAULT_ID,
        DEFAULT_ID,
      ),
    ).toEqual({ held: false, targetId: 'work', changed: true });
  });

  it('reports no change when the winner is already active', () => {
    expect(
      resolveScheduleTarget(
        { winnerId: 'work', held: false },
        'work',
        DEFAULT_ID,
      ),
    ).toEqual({ held: false, targetId: 'work', changed: false });
  });

  it('falls back to the Default profile when nothing is in schedule', () => {
    expect(
      resolveScheduleTarget(
        { winnerId: null, held: false },
        'work',
        DEFAULT_ID,
      ),
    ).toEqual({ held: false, targetId: DEFAULT_ID, changed: true });
  });

  it('reports no change when already on Default and nothing matches', () => {
    expect(
      resolveScheduleTarget(
        { winnerId: null, held: false },
        DEFAULT_ID,
        DEFAULT_ID,
      ),
    ).toEqual({ held: false, targetId: DEFAULT_ID, changed: false });
  });

  it('suppresses switching entirely when held', () => {
    expect(
      resolveScheduleTarget(
        { winnerId: 'work', held: true },
        DEFAULT_ID,
        DEFAULT_ID,
      ),
    ).toEqual({ held: true, targetId: null, changed: false });
  });
});

describe('endOfToday', () => {
  it('returns a timestamp strictly greater than now', () => {
    const now = dt(10, 30, 23, 59);
    expect(endOfToday(now)).toBeGreaterThan(now.getTime());
  });

  it('lands exactly on the next local midnight', () => {
    const end = new Date(endOfToday(dt(10, 30, 23, 59)));
    expect(end.getHours()).toBe(0);
    expect(end.getMinutes()).toBe(0);
    expect(end.getSeconds()).toBe(0);
    expect(end.getMilliseconds()).toBe(0);
    // dt(10, 30) is November 30, so the next local midnight is December 1.
    expect(end.getMonth()).toBe(11);
    expect(end.getDate()).toBe(1);
  });

  it('crosses a month boundary correctly', () => {
    const end = new Date(endOfToday(new Date(2026, 0, 31, 23, 30, 0, 0)));
    expect(end.getFullYear()).toBe(2026);
    expect(end.getMonth()).toBe(1); // February
    expect(end.getDate()).toBe(1);
    expect(end.getHours()).toBe(0);
    expect(end.getMinutes()).toBe(0);
  });
});

describe('shouldPromptScheduleEnd', () => {
  const input = (overrides = {}) => ({
    reason: 'none',
    winnerId: null,
    currentId: 'work',
    defaultId: 'default',
    activatedId: 'work',
    ...overrides,
  });

  it('prompts when reason is none, current is non-default, and the flag matches', () => {
    expect(shouldPromptScheduleEnd(input())).toEqual({ prompt: true, stale: false });
  });

  it('does not prompt on a schedule reason', () => {
    expect(
      shouldPromptScheduleEnd(input({ reason: 'schedule', winnerId: 'work' })),
    ).toEqual({ prompt: false, stale: false });
  });

  it('does not prompt when the current profile is the default', () => {
    expect(
      shouldPromptScheduleEnd(input({ currentId: 'default', activatedId: 'default' })),
    ).toEqual({ prompt: false, stale: false });
  });

  it('does not prompt when the flag is null (no schedule activation recorded)', () => {
    expect(
      shouldPromptScheduleEnd(input({ activatedId: null })),
    ).toEqual({ prompt: false, stale: false });
  });

  it('reports a stale flag when the flag id differs from the current profile', () => {
    expect(
      shouldPromptScheduleEnd(input({ currentId: 'personal', activatedId: 'work' })),
    ).toEqual({ prompt: false, stale: true });
  });
});
