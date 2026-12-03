/**
 * Unit tests for taskNotchStats in app/widgets/tasks/utils.js.
 *
 * The notch badge shows three numbers derived from the task list:
 * pending (all not-completed), overdue (due before now) and dueSoon
 * (due within the next 24 hours). A due value that cannot be parsed must
 * only count toward pending, and completed tasks never count at all.
 */

import { describe, it, expect } from 'vitest';
import { taskNotchStats } from '../../../app/widgets/tasks/utils';

const NOW = Date.parse('2026-12-03T12:00:00.000Z');
const HOUR = 60 * 60 * 1000;

const task = (overrides = {}) => ({
  id: 't1',
  title: 'Task',
  completed: false,
  due: null,
  ...overrides,
});

describe('taskNotchStats', () => {
  it('returns zeros for an empty or missing list', () => {
    expect(taskNotchStats([], NOW)).toEqual({
      pending: 0,
      dueSoon: 0,
      overdue: 0,
    });
    expect(taskNotchStats(null, NOW)).toEqual({
      pending: 0,
      dueSoon: 0,
      overdue: 0,
    });
    expect(taskNotchStats(undefined, NOW)).toEqual({
      pending: 0,
      dueSoon: 0,
      overdue: 0,
    });
  });

  it('counts every not-completed task as pending', () => {
    const stats = taskNotchStats(
      [task({ id: 'a' }), task({ id: 'b' }), task({ id: 'c' })],
      NOW,
    );
    expect(stats.pending).toBe(3);
    expect(stats.overdue).toBe(0);
    expect(stats.dueSoon).toBe(0);
  });

  it('counts a due date before now as overdue only', () => {
    const stats = taskNotchStats(
      [task({ due: new Date(NOW - HOUR).toISOString() })],
      NOW,
    );
    expect(stats).toEqual({ pending: 1, dueSoon: 0, overdue: 1 });
  });

  it('counts a due date within the next 24 hours as dueSoon only', () => {
    const stats = taskNotchStats(
      [task({ due: new Date(NOW + HOUR).toISOString() })],
      NOW,
    );
    expect(stats).toEqual({ pending: 1, dueSoon: 1, overdue: 0 });
  });

  it('treats a due date exactly 24 hours away as dueSoon', () => {
    const stats = taskNotchStats(
      [task({ due: new Date(NOW + 24 * HOUR).toISOString() })],
      NOW,
    );
    expect(stats.dueSoon).toBe(1);
    expect(stats.overdue).toBe(0);
  });

  it('ignores a due date beyond 24 hours for both due counts', () => {
    const stats = taskNotchStats(
      [task({ due: new Date(NOW + 24 * HOUR + 1).toISOString() })],
      NOW,
    );
    expect(stats).toEqual({ pending: 1, dueSoon: 0, overdue: 0 });
  });

  it('counts an unparseable or empty due only toward pending', () => {
    const stats = taskNotchStats(
      [
        task({ id: 'a', due: 'not-a-date' }),
        task({ id: 'b', due: '' }),
        task({ id: 'c', due: null }),
      ],
      NOW,
    );
    expect(stats).toEqual({ pending: 3, dueSoon: 0, overdue: 0 });
  });

  it('excludes completed tasks from all three counts', () => {
    const stats = taskNotchStats(
      [
        task({ id: 'done-overdue', completed: true, due: '2026-12-01T00:00:00.000Z' }),
        task({ id: 'done-soon', completed: true, due: new Date(NOW + HOUR).toISOString() }),
        task({ id: 'done-plain', completed: true }),
        task({ id: 'open', due: new Date(NOW + HOUR).toISOString() }),
      ],
      NOW,
    );
    expect(stats).toEqual({ pending: 1, dueSoon: 1, overdue: 0 });
  });

  it('mixes overdue, dueSoon and plain tasks correctly', () => {
    const stats = taskNotchStats(
      [
        task({ id: 'a', due: '2026-12-02T00:00:00.000Z' }),
        task({ id: 'b', due: new Date(NOW + 2 * HOUR).toISOString() }),
        task({ id: 'c' }),
        task({ id: 'd', due: 'garbage' }),
      ],
      NOW,
    );
    expect(stats).toEqual({ pending: 4, dueSoon: 1, overdue: 1 });
  });

  it('defaults now to the current time', () => {
    const stats = taskNotchStats([
      task({ due: new Date(Date.now() - HOUR).toISOString() }),
    ]);
    expect(stats.overdue).toBe(1);
  });
});
