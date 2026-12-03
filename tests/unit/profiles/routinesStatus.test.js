/**
 * Tests for the routine status helpers added in 5.1.0: `nextScheduleRun`,
 * `formatNextRun` and `routineStatus` in app/profiles/routines.js.
 */
import { describe, it, expect } from 'vitest';
import {
  nextScheduleRun,
  formatNextRun,
  routineStatus,
} from '../../../app/profiles/routines.js';

// Monday 2026-01-05 (getDay() === 1)
const weekdays = { type: 'schedule', time: '09:00', days: [1, 2, 3, 4, 5] };

describe('nextScheduleRun', () => {
  it('Mon 08:00 with Mon to Fri 09:00 gives today 09:00', () => {
    const now = new Date(2026, 0, 5, 8, 0, 0, 0);
    expect(nextScheduleRun(weekdays, now)).toEqual(new Date(2026, 0, 5, 9, 0, 0, 0));
  });

  it('Mon 10:00 gives Tue 09:00', () => {
    const now = new Date(2026, 0, 5, 10, 0, 0, 0);
    expect(nextScheduleRun(weekdays, now)).toEqual(new Date(2026, 0, 6, 9, 0, 0, 0));
  });

  it('Fri 10:00 gives Mon 09:00', () => {
    const now = new Date(2026, 0, 9, 10, 0, 0, 0);
    expect(nextScheduleRun(weekdays, now)).toEqual(new Date(2026, 0, 12, 9, 0, 0, 0));
  });

  it('invalid or missing time gives null', () => {
    expect(nextScheduleRun({ type: 'schedule', time: null, days: [1] }, new Date(2026, 0, 5, 8))).toBeNull();
    expect(nextScheduleRun({ type: 'schedule', time: '99:99', days: [1] }, new Date(2026, 0, 5, 8))).toBeNull();
    expect(nextScheduleRun({ type: 'schedule', time: '9:5', days: [1] }, new Date(2026, 0, 5, 8))).toBeNull();
    expect(nextScheduleRun({ type: 'schedule', days: [1] }, new Date(2026, 0, 5, 8))).toBeNull();
  });

  it('returns null for a non-schedule trigger or missing trigger', () => {
    expect(nextScheduleRun({ type: 'manual' }, new Date(2026, 0, 5, 8))).toBeNull();
    expect(nextScheduleRun(null, new Date(2026, 0, 5, 8))).toBeNull();
  });

  it('empty days matches isRoutineScheduleDue: never due', () => {
    expect(nextScheduleRun({ type: 'schedule', time: '09:00', days: [] }, new Date(2026, 0, 5, 8))).toBeNull();
  });

  it('returns the next day when now is exactly the trigger time (strictly after)', () => {
    const now = new Date(2026, 0, 5, 9, 0, 0, 0);
    expect(nextScheduleRun(weekdays, now)).toEqual(new Date(2026, 0, 6, 9, 0, 0, 0));
  });

  it('wraps to the following week when today is after the last listed day', () => {
    const now = new Date(2026, 0, 10, 10, 0, 0, 0); // Saturday
    expect(nextScheduleRun(weekdays, now)).toEqual(new Date(2026, 0, 12, 9, 0, 0, 0));
  });
});

describe('formatNextRun', () => {
  const now = new Date(2026, 0, 5, 8, 0, 0, 0); // Monday

  it('formats today as Today HH:mm', () => {
    expect(formatNextRun(new Date(2026, 0, 5, 9, 0, 0, 0), now)).toBe('Today 09:00');
  });

  it('formats tomorrow as Tomorrow HH:mm', () => {
    expect(formatNextRun(new Date(2026, 0, 6, 9, 0, 0, 0), now)).toBe('Tomorrow 09:00');
  });

  it('formats a later weekday as its short name', () => {
    expect(formatNextRun(new Date(2026, 0, 12, 9, 0, 0, 0), now)).toBe('Mon 09:00');
  });

  it('returns an empty string for a null date', () => {
    expect(formatNextRun(null, now)).toBe('');
  });
});

describe('routineStatus', () => {
  const now = new Date(2026, 0, 5, 8, 0, 0, 0);

  it('reads Off for a disabled routine', () => {
    expect(
      routineStatus({
        routine: { enabled: false, trigger: { type: 'manual' } },
        lastRunAt: 123,
        ageLabel: '2h ago',
      }),
    ).toBe('Off');
  });

  it('reads Never ran when there is no last run', () => {
    expect(
      routineStatus({
        routine: { enabled: true, trigger: { type: 'manual' } },
        lastRunAt: null,
        ageLabel: '',
      }),
    ).toBe('Never ran');
  });

  it('reads Ran <ageLabel> when a last run is set', () => {
    expect(
      routineStatus({
        routine: { enabled: true, trigger: { type: 'manual' } },
        lastRunAt: 123,
        ageLabel: '2h ago',
      }),
    ).toBe('Ran 2h ago');
  });

  it('reads Next <formatNextRun> for a schedule routine', () => {
    expect(
      routineStatus({
        routine: { enabled: true, trigger: { type: 'schedule', time: '09:00', days: [1, 2, 3, 4, 5] } },
        lastRunAt: null,
        nextRun: new Date(2026, 0, 5, 9, 0, 0, 0),
        ageLabel: '',
        now,
      }),
    ).toBe('Next Today 09:00');
  });
});
