/**
 * Unit tests for dueLabel in app/widgets/tasks/utils.js.
 *
 * Google Tasks returns `due` as UTC midnight, so the fixtures use full
 * timestamps and the helper must compare only the date part (local day).
 */

import { describe, it, expect } from 'vitest';
import dayjs from 'dayjs';
import { dueLabel } from '../../../app/widgets/tasks/utils';

const now = dayjs('2026-12-03T12:00:00');

describe('dueLabel', () => {
  it('labels a task due today as Today with the accent tone', () => {
    expect(dueLabel('2026-12-03T00:00:00.000Z', now)).toEqual({
      text: 'Today',
      tone: 'today',
    });
  });

  it('labels a task due tomorrow as Tomorrow', () => {
    expect(dueLabel('2026-12-04T00:00:00.000Z', now)).toEqual({
      text: 'Tomorrow',
      tone: 'later',
    });
  });

  it('labels a past due date with a short date and the overdue tone', () => {
    expect(dueLabel('2026-12-01T00:00:00.000Z', now)).toEqual({
      text: 'Dec 1',
      tone: 'overdue',
    });
  });

  it('returns null when there is no due date', () => {
    expect(dueLabel(null, now)).toBeNull();
    expect(dueLabel(undefined, now)).toBeNull();
    expect(dueLabel('', now)).toBeNull();
  });

  it('labels a far future date with month and day', () => {
    expect(dueLabel('2026-12-20T00:00:00.000Z', now)).toEqual({
      text: 'Dec 20',
      tone: 'later',
    });
  });

  it('treats a date one day before today as overdue at any hour of the day', () => {
    const lateToday = dayjs('2026-12-03T23:59:59');
    const startOfToday = dayjs('2026-12-03T00:00:01');
    expect(dueLabel('2026-12-02T00:00:00.000Z', lateToday)).toEqual({
      text: 'Dec 2',
      tone: 'overdue',
    });
    expect(dueLabel('2026-12-03T00:00:00.000Z', startOfToday)).toEqual({
      text: 'Today',
      tone: 'today',
    });
  });

  it('uses the weekday within a week and month plus day from seven days out', () => {
    expect(dueLabel('2026-12-06T00:00:00.000Z', now)).toEqual({
      text: 'Sun',
      tone: 'later',
    });
    expect(dueLabel('2026-12-10T00:00:00.000Z', now)).toEqual({
      text: 'Dec 10',
      tone: 'later',
    });
  });
});
