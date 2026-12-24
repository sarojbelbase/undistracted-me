/**
 * Unit tests for app/utilities/notchMirrors.js.
 *
 * These writers copy localStorage-backed state into chrome.storage.local for
 * the notch content script, which cannot read localStorage. Every writer is
 * best-effort: it must swallow a missing chrome API and never throw, because
 * the source of truth must keep working when the mirror fails.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { nextCountdown } from '../../../app/hooks/useNotchPomodoroSync';
import {
  writeNotchPomodoro,
  writeNotchBookmarks,
  writeNotchTasks,
} from '../../../app/utilities/notchMirrors';

const POMODORO_KEY = 'um_notch_pomodoro';
const BOOKMARKS_KEY = 'um_notch_bookmarks';
const TASKS_KEY = 'um_notch_tasks';

/** Install a chrome.storage.local.set spy and return the mock. */
const stubChrome = () => {
  const set = vi.fn(() => Promise.resolve());
  globalThis.chrome = { storage: { local: { set } } };
  return set;
};

const lastPayload = (set, key) => {
  const call = set.mock.calls[set.mock.calls.length - 1];
  return call?.[0]?.[key];
};

beforeEach(() => {
  delete globalThis.chrome;
});

afterEach(() => {
  delete globalThis.chrome;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('writeNotchPomodoro', () => {
  it('carries where a website-started session came from and who owns it', () => {
    const set = stubChrome();

    writeNotchPomodoro({
      running: true,
      endTime: 1764770400000,
      duration: 1500,
      preset: '25 min',
      source: 'website',
      owner: 'sw',
      id: 's1',
      host: 'github.com',
    });

    expect(lastPayload(set, POMODORO_KEY)).toMatchObject({ source: 'website', owner: 'sw', id: 's1', host: 'github.com' });
  });

  it('mirrors a running session without the live remaining value', () => {
    const set = stubChrome();

    writeNotchPomodoro({
      running: true,
      endTime: 1764770400000,
      duration: 1500,
      sessionType: 'focus',
      preset: '25 min',
      remaining: 1200,
    });

    expect(set).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith({
      [POMODORO_KEY]: {
        running: true,
        endTime: 1764770400000,
        duration: 1500,
        sessionType: 'focus',
        preset: '25 min',
        source: 'canvas',
        owner: 'app',
        id: null,
        host: null,
      },
    });
    expect(lastPayload(set, POMODORO_KEY)).not.toHaveProperty('remaining');
  });

  it('omits undefined fields with safe defaults', () => {
    const set = stubChrome();

    writeNotchPomodoro({ running: true, endTime: 1764770400000 });

    expect(lastPayload(set, POMODORO_KEY)).toEqual({
      running: true,
      endTime: 1764770400000,
      duration: 0,
      sessionType: 'focus',
      preset: '',
      source: 'canvas',
      owner: 'app',
      id: null,
      host: null,
    });
  });

  it('writes null when the session is paused', () => {
    const set = stubChrome();

    writeNotchPomodoro({ running: false, endTime: null });

    expect(set).toHaveBeenCalledWith({ [POMODORO_KEY]: null });
  });

  it('writes null when running has no endTime', () => {
    const set = stubChrome();

    writeNotchPomodoro({ running: true, endTime: null });

    expect(set).toHaveBeenCalledWith({ [POMODORO_KEY]: null });
  });

  it('writes null for a null state', () => {
    const set = stubChrome();

    writeNotchPomodoro(null);

    expect(set).toHaveBeenCalledWith({ [POMODORO_KEY]: null });
  });
});

describe('writeNotchBookmarks', () => {
  it('caps the mirrored list at 10 entries', () => {
    const set = stubChrome();
    const bookmarks = Array.from({ length: 15 }, (_, i) => ({
      url: `https://example.com/${i}`,
      title: `Site ${i}`,
      addedAt: 1000 + i,
    }));

    writeNotchBookmarks(bookmarks);

    const list = lastPayload(set, BOOKMARKS_KEY);
    expect(list).toHaveLength(10);
    expect(list[0].url).toBe('https://example.com/0');
    expect(list[9].url).toBe('https://example.com/9');
  });

  it('drops entries without a url', () => {
    const set = stubChrome();

    writeNotchBookmarks([
      { url: 'https://keep.com', title: 'Keep' },
      { title: 'No url' },
      { url: '', title: 'Empty url' },
      null,
    ]);

    expect(lastPayload(set, BOOKMARKS_KEY)).toEqual([
      { url: 'https://keep.com', title: 'Keep', addedAt: expect.any(Number) },
    ]);
  });

  it('falls back to the url as title and now as addedAt', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-03T12:00:00.000Z'));
    const set = stubChrome();

    writeNotchBookmarks([{ url: 'https://example.com', addedAt: 'nope' }]);

    expect(lastPayload(set, BOOKMARKS_KEY)).toEqual([
      {
        url: 'https://example.com',
        title: 'https://example.com',
        addedAt: Date.now(),
      },
    ]);
  });

  it('preserves a numeric addedAt and writes an empty list for non-arrays', () => {
    const set = stubChrome();

    writeNotchBookmarks([{ url: 'https://example.com', addedAt: 1234 }]);
    expect(lastPayload(set, BOOKMARKS_KEY)[0].addedAt).toBe(1234);

    writeNotchBookmarks(null);
    expect(lastPayload(set, BOOKMARKS_KEY)).toEqual([]);
  });
});

describe('writeNotchTasks', () => {
  it('mirrors non-negative numeric counts', () => {
    const set = stubChrome();

    writeNotchTasks({ pending: 4, dueSoon: 2, overdue: 1 });

    expect(set).toHaveBeenCalledWith({
      [TASKS_KEY]: { pending: 4, dueSoon: 2, overdue: 1, top: [] },
    });
  });

  it('coerces missing, negative and non-numeric values to 0', () => {
    const set = stubChrome();

    writeNotchTasks({ pending: -3, dueSoon: 'many', overdue: undefined });

    expect(lastPayload(set, TASKS_KEY)).toEqual({
      pending: 0,
      dueSoon: 0,
      overdue: 0,
      top: [],
    });
  });

  it('clamps the result at zero and defaults a null payload', () => {
    const set = stubChrome();

    writeNotchTasks({ pending: '-5' });
    expect(lastPayload(set, TASKS_KEY)).toEqual({
      pending: 0,
      dueSoon: 0,
      overdue: 0,
      top: [],
    });

    writeNotchTasks(null);
    expect(lastPayload(set, TASKS_KEY)).toEqual({
      pending: 0,
      dueSoon: 0,
      overdue: 0,
      top: [],
    });
  });

  it('passes the ranked top tasks straight through', () => {
    const set = stubChrome();
    const top = [
      { id: 'a', title: 'Ship the plan', due: '2026-12-03T09:00:00.000Z' },
      { id: 'b', title: 'Reply to Sam', due: null },
    ];

    writeNotchTasks({ pending: 3, dueSoon: 1, overdue: 1, top });

    expect(lastPayload(set, TASKS_KEY)).toEqual({
      pending: 3,
      dueSoon: 1,
      overdue: 1,
      top,
    });
  });

  it('writes an empty top array when the value is not an array', () => {
    const set = stubChrome();

    writeNotchTasks({ pending: 1, top: 'nope' });

    expect(lastPayload(set, TASKS_KEY).top).toEqual([]);
  });
});

describe('nextCountdown', () => {
  const now = new Date(2026, 11, 23, 12).getTime();

  it('picks the nearest one ahead and skips what is over or counts up', () => {
    expect(nextCountdown([
      { title: 'Over', targetDate: '2026-12-01' },
      { title: 'Since', targetDate: '2027-01-01', mode: 'since' },
      { title: 'Launch', targetDate: '2027-02-01', targetTime: '09:30' },
      { title: 'Trip', targetDate: '2027-01-05' },
    ], now)).toEqual({ title: 'Trip', targetMs: new Date(2027, 0, 5).getTime() });
  });

  it('is null when nothing is ahead', () => {
    expect(nextCountdown([], now)).toBeNull();
    expect(nextCountdown([{ title: 'No date' }], now)).toBeNull();
  });
});

describe('missing chrome.storage', () => {
  it('does not throw from any writer when chrome is undefined', () => {
    delete globalThis.chrome;

    expect(() => writeNotchPomodoro({ running: true, endTime: 1 })).not.toThrow();
    expect(() => writeNotchBookmarks([{ url: 'https://example.com' }])).not.toThrow();
    expect(() => writeNotchTasks({ pending: 1 })).not.toThrow();
  });

  it('does not throw when chrome exists without storage.local', () => {
    globalThis.chrome = {};

    expect(() =>
      writeNotchTasks({ pending: 3, dueSoon: 1, overdue: 0 }),
    ).not.toThrow();
  });

  it('swallows a synchronous throw from storage.set', () => {
    globalThis.chrome = {
      storage: {
        local: {
          set: () => {
            throw new Error('quota exceeded');
          },
        },
      },
    };

    expect(() => writeNotchTasks({ pending: 1 })).not.toThrow();
  });
});
