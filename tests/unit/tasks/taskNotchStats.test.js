/**
 * Unit tests for taskNotchStats in app/widgets/tasks/utils.js.
 *
 * The notch badge shows three numbers derived from the task list:
 * pending (all not-completed), overdue (due before now) and dueSoon
 * (due within the next 24 hours). A due value that cannot be parsed must
 * only count toward pending, and completed tasks never count at all.
 *
 * The stats also carry `top`, up to three pending tasks for the notch strip,
 * ordered overdue first, then earliest due, then most recently updated.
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
      top: [],
    });
    expect(taskNotchStats(null, NOW)).toEqual({
      pending: 0,
      dueSoon: 0,
      overdue: 0,
      top: [],
    });
    expect(taskNotchStats(undefined, NOW)).toEqual({
      pending: 0,
      dueSoon: 0,
      overdue: 0,
      top: [],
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
    expect(stats).toMatchObject({ pending: 1, dueSoon: 0, overdue: 1 });
  });

  it('counts a due date within the next 24 hours as dueSoon only', () => {
    const stats = taskNotchStats(
      [task({ due: new Date(NOW + HOUR).toISOString() })],
      NOW,
    );
    expect(stats).toMatchObject({ pending: 1, dueSoon: 1, overdue: 0 });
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
    expect(stats).toMatchObject({ pending: 1, dueSoon: 0, overdue: 0 });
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
    expect(stats).toMatchObject({ pending: 3, dueSoon: 0, overdue: 0 });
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
    expect(stats).toMatchObject({ pending: 1, dueSoon: 1, overdue: 0 });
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
    expect(stats).toMatchObject({ pending: 4, dueSoon: 1, overdue: 1 });
  });

  it('defaults now to the current time', () => {
    const stats = taskNotchStats([
      task({ due: new Date(Date.now() - HOUR).toISOString() }),
    ]);
    expect(stats.overdue).toBe(1);
  });
});

describe('taskNotchStats top', () => {
  it('returns an empty top list when nothing is pending', () => {
    expect(taskNotchStats([], NOW).top).toEqual([]);
    expect(
      taskNotchStats(
        [task({ id: 'done', completed: true, due: new Date(NOW - HOUR).toISOString() })],
        NOW,
      ).top,
    ).toEqual([]);
  });

  it('orders overdue tasks first, then by earliest due date', () => {
    const stats = taskNotchStats(
      [
        task({ id: 'later', due: new Date(NOW + 5 * HOUR).toISOString() }),
        task({ id: 'overdue-recent', due: new Date(NOW - HOUR).toISOString() }),
        task({ id: 'sooner', due: new Date(NOW + HOUR).toISOString() }),
        task({ id: 'overdue-old', due: new Date(NOW - 5 * HOUR).toISOString() }),
      ],
      NOW,
    );

    expect(stats.top.map((t) => t.id)).toEqual([
      'overdue-old',
      'overdue-recent',
      'sooner',
    ]);
  });

  it('caps the list at three tasks', () => {
    const tasks = [1, 2, 3, 4, 5].map((n) =>
      task({ id: `t${n}`, due: new Date(NOW + n * HOUR).toISOString() }),
    );

    const stats = taskNotchStats(tasks, NOW);

    expect(stats.top).toHaveLength(3);
    expect(stats.top.map((t) => t.id)).toEqual(['t1', 't2', 't3']);
  });

  it('breaks a due-date tie by most recently updated, then createdAt', () => {
    const due = new Date(NOW + HOUR).toISOString();
    const stats = taskNotchStats(
      [
        task({ id: 'fresh', due, updatedAt: 300, createdAt: 1 }),
        task({ id: 'created-only', due, createdAt: 200 }),
        task({ id: 'stale', due, updatedAt: 100, createdAt: 999 }),
      ],
      NOW,
    );

    expect(stats.top.map((t) => t.id)).toEqual([
      'fresh',
      'created-only',
      'stale',
    ]);
  });

  it('puts tasks without a parseable due date after dated tasks, newest first', () => {
    const stats = taskNotchStats(
      [
        task({ id: 'undated-new', updatedAt: 500 }),
        task({ id: 'dated', due: new Date(NOW + HOUR).toISOString(), updatedAt: 1 }),
        task({ id: 'garbage', due: 'not-a-date', updatedAt: 400 }),
        task({ id: 'undated-old', updatedAt: 100 }),
      ],
      NOW,
    );

    expect(stats.top.map((t) => t.id)).toEqual([
      'dated',
      'undated-new',
      'garbage',
    ]);
  });

  it('clips titles to 80 characters and keeps due verbatim', () => {
    const due = '2026-12-03T09:00:00.000Z';
    const stats = taskNotchStats(
      [task({ id: 'long', title: 'x'.repeat(120), due })],
      NOW,
    );

    expect(stats.top).toEqual([{ id: 'long', title: 'x'.repeat(80), due }]);
  });

  it('returns only id, title and due for each entry', () => {
    const stats = taskNotchStats(
      [
        task({
          id: 'a',
          title: 'Ship it',
          due: null,
          updatedAt: 5,
          createdAt: 4,
        }),
      ],
      NOW,
    );

    expect(stats.top).toEqual([{ id: 'a', title: 'Ship it', due: null }]);
  });

  it('leaves completed tasks out of top', () => {
    const stats = taskNotchStats(
      [
        task({
          id: 'done',
          completed: true,
          due: new Date(NOW - HOUR).toISOString(),
        }),
        task({ id: 'open' }),
      ],
      NOW,
    );

    expect(stats.top.map((t) => t.id)).toEqual(['open']);
  });

  it('does not mutate the input array or its tasks', () => {
    const tasks = [
      task({ id: 'a', due: new Date(NOW + 2 * HOUR).toISOString() }),
      task({ id: 'b', due: new Date(NOW - HOUR).toISOString() }),
    ];
    const before = tasks.map((t) => ({ ...t }));

    taskNotchStats(tasks, NOW);

    expect(tasks).toEqual(before);
    expect(tasks.map((t) => t.id)).toEqual(['a', 'b']);
  });
});
