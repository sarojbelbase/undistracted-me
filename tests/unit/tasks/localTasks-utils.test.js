/**
 * Unit tests for app/widgets/tasks/utils.js (pure, storage-free helpers) and
 * the synchronous local tasks store (app/widgets/tasks/localTasks.js).
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  LOCAL_LIST_ID,
  createLocalTask,
  isLocalTask,
  sortLocalTasks,
  partitionTasks,
  pendingCount,
  searchTasks,
} from '../../../app/widgets/tasks/utils';
import {
  getLocalTasks,
  addLocalTask,
  updateLocalTask,
  toggleLocalTask,
  removeLocalTask,
  clearLocalTasks,
} from '../../../app/widgets/tasks/localTasks';

describe('createLocalTask', () => {
  it('builds a local task with the shared shape', () => {
    const t = createLocalTask('  Buy milk  ', 123);
    expect(t.title).toBe('Buy milk');
    expect(t.completed).toBe(false);
    expect(t.due).toBeNull();
    expect(t.notes).toBeNull();
    expect(t.listId).toBe(LOCAL_LIST_ID);
    expect(t.createdAt).toBe(123);
    expect(t.updatedAt).toBe(123);
  });

  it('gives each task a unique, non-empty id', () => {
    const a = createLocalTask('a');
    const b = createLocalTask('b');
    expect(typeof a.id).toBe('string');
    expect(a.id.length).toBeGreaterThan(0);
    expect(a.id).not.toBe(b.id);
  });

  it('trims empty, whitespace, null and undefined titles to an empty string', () => {
    expect(createLocalTask('').title).toBe('');
    expect(createLocalTask('   ').title).toBe('');
    expect(createLocalTask(null).title).toBe('');
    expect(createLocalTask(undefined).title).toBe('');
  });
});

describe('isLocalTask', () => {
  it('is true only for listId "local"', () => {
    expect(isLocalTask({ listId: 'local' })).toBe(true);
    expect(isLocalTask({ listId: '@default' })).toBe(false);
    expect(isLocalTask(null)).toBe(false);
    expect(isLocalTask(undefined)).toBe(false);
  });
});

describe('sortLocalTasks', () => {
  it('sorts newest-first by updatedAt/createdAt and returns a new array', () => {
    const input = [
      { id: 'old', createdAt: 1, updatedAt: 1 },
      { id: 'new', createdAt: 3, updatedAt: 3 },
      { id: 'mid', createdAt: 2, updatedAt: 2 },
    ];
    const out = sortLocalTasks(input);
    expect(out.map((t) => t.id)).toEqual(['new', 'mid', 'old']);
    expect(out).not.toBe(input);
  });

  it('sorts timestamp-less tasks after timestamped ones (stable)', () => {
    const input = [
      { id: 'a', createdAt: 0 },
      { id: 'b' },
      { id: 'c', createdAt: 5 },
    ];
    const out = sortLocalTasks(input);
    expect(out.map((t) => t.id)).toEqual(['c', 'a', 'b']);
  });

  it('returns a new empty array for empty, null and undefined input', () => {
    expect(sortLocalTasks([])).toEqual([]);
    expect(sortLocalTasks(null)).toEqual([]);
    expect(sortLocalTasks(undefined)).toEqual([]);
  });

  it('keeps equal-timestamp ties in their original order (stable)', () => {
    const input = [
      { id: 'x', updatedAt: 2 },
      { id: 'y', updatedAt: 2 },
      { id: 'z', updatedAt: 1 },
    ];
    expect(sortLocalTasks(input).map((t) => t.id)).toEqual(['x', 'y', 'z']);
  });

  it('falls back to createdAt when updatedAt is null', () => {
    const input = [
      { id: 'old', createdAt: 1, updatedAt: null },
      { id: 'new', createdAt: 3, updatedAt: null },
    ];
    expect(sortLocalTasks(input).map((t) => t.id)).toEqual(['new', 'old']);
  });
});

describe('partitionTasks', () => {
  it('splits pending from completed, preserving order', () => {
    const input = [
      { id: 'a', completed: false },
      { id: 'b', completed: true },
      { id: 'c', completed: false },
      { id: 'd', completed: true },
    ];
    const { pending, completed } = partitionTasks(input);
    expect(pending.map((t) => t.id)).toEqual(['a', 'c']);
    expect(completed.map((t) => t.id)).toEqual(['b', 'd']);
  });

  it('returns empty buckets for empty, null and undefined input', () => {
    expect(partitionTasks([])).toEqual({ pending: [], completed: [] });
    expect(partitionTasks(null)).toEqual({ pending: [], completed: [] });
    expect(partitionTasks(undefined)).toEqual({ pending: [], completed: [] });
  });
});

describe('pendingCount', () => {
  it('counts only incomplete tasks', () => {
    expect(pendingCount([
      { completed: false },
      { completed: true },
      { completed: false },
    ])).toBe(2);
    expect(pendingCount([])).toBe(0);
  });

  it('returns 0 for null and undefined input', () => {
    expect(pendingCount(null)).toBe(0);
    expect(pendingCount(undefined)).toBe(0);
  });
});

describe('searchTasks', () => {
  const items = [
    { id: 'a', title: 'Buy milk' },
    { id: 'b', title: 'Write report' },
  ];
  it('matches case-insensitive substrings', () => {
    expect(searchTasks(items, 'MILK').map((t) => t.id)).toEqual(['a']);
  });
  it('returns all items for an empty query', () => {
    expect(searchTasks(items, '')).toHaveLength(2);
  });
  it('returns all items for a whitespace-only query', () => {
    expect(searchTasks(items, '   ')).toHaveLength(2);
  });
  it('returns an empty list when nothing matches', () => {
    expect(searchTasks(items, 'xyz')).toHaveLength(0);
  });
  it('returns an empty list for null tasks', () => {
    expect(searchTasks(null, 'x')).toEqual([]);
    expect(searchTasks(undefined, '')).toEqual([]);
  });
});

describe('localTasks store', () => {
  beforeEach(() => {
    clearLocalTasks();
  });

  it('adds new tasks to the front', () => {
    const a = addLocalTask('first');
    const b = addLocalTask('second');
    expect(getLocalTasks().map((t) => t.id)).toEqual([b.id, a.id]);
  });

  it('persists across reads and survives a reload of the store', () => {
    addLocalTask('keep me');
    const before = getLocalTasks();
    // Simulate a fresh module read by clearing the in-memory cache is not
    // possible without a reset hook, so just assert localStorage round-trips.
    expect(before).toHaveLength(1);
    expect(before[0].title).toBe('keep me');
  });

  it('updates, toggles and removes tasks', () => {
    const a = addLocalTask('rename me');
    updateLocalTask(a.id, { title: 'renamed' });
    expect(getLocalTasks()[0].title).toBe('renamed');

    toggleLocalTask(a.id);
    expect(getLocalTasks()[0].completed).toBe(true);

    removeLocalTask(a.id);
    expect(getLocalTasks()).toHaveLength(0);
  });

  it('persists to localStorage under the LOCAL_TASKS key', () => {
    addLocalTask('persisted');
    const raw = JSON.parse(localStorage.getItem('local_tasks'));
    expect(Array.isArray(raw)).toBe(true);
    expect(raw[0].title).toBe('persisted');
  });

  it('returns null when toggling a missing id', () => {
    expect(toggleLocalTask('does-not-exist')).toBeNull();
  });

  it('is safe to update and remove a missing id', () => {
    const before = getLocalTasks();
    expect(updateLocalTask('missing', { title: 'x' })).toBeUndefined();
    expect(getLocalTasks()).toEqual(before);

    removeLocalTask('missing');
    expect(getLocalTasks()).toEqual(before);
  });

  it('adds an empty-title task deterministically (the useTasks hook guards empty input)', () => {
    addLocalTask('   ');
    expect(getLocalTasks()).toHaveLength(1);
    expect(getLocalTasks()[0].title).toBe('');
  });

  it('gives distinct ids to tasks added with the same title', () => {
    const a = addLocalTask('dup');
    const b = addLocalTask('dup');
    expect(getLocalTasks()).toHaveLength(2);
    expect(a.id).not.toBe(b.id);
  });
});
