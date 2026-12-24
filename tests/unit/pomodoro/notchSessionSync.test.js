/**
 * Focus sessions that cross surfaces: a timer started from the notch on a
 * website is adopted by the first app tab, completed sessions remember where
 * they started and finished, and stopped sessions never count as focus time.
 *
 * What can go wrong:
 *  - Adopting a session the service worker still owns would make both complete
 *    it (a duplicate history entry), so adoption must flip the mirror owner.
 *  - A second tab (or a stale mirror) must not replace a live local session.
 *  - A stopped session must not extend the streak or today's minutes.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  adoptNotchPomodoro,
  completePomodoro,
  loadHistory,
  POMODORO_ADOPTED_EVENT,
  readPomodoro,
  startPomodoro,
} from '../../../app/widgets/pomodoro/utils';
import { focusStats } from '../../../app/widgets/pomodoro/stats';
import { SOURCE } from '../../../app/widgets/pomodoro/constants';
import { STORAGE_KEYS } from '../../../app/constants/storageKeys';

const NOW = new Date('2026-12-10T10:00:00Z');
const remainingOf = (endTime) => Math.round((endTime - Date.now()) / 1000);

const mirror = (over = {}) => ({
  running: true,
  endTime: Date.now() + 10 * 60 * 1000,
  duration: 1500,
  sessionType: 'focus',
  preset: '25 min',
  source: 'website',
  owner: 'sw',
  id: 's1',
  host: 'github.com',
  ...over,
});

describe('adoptNotchPomodoro', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.stubGlobal('chrome', { storage: { local: { set: vi.fn() } } });
  });
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('adopts a worker-owned session and hands ownership to the app', () => {
    const endTime = Date.now() + 10 * 60 * 1000;

    expect(adoptNotchPomodoro(mirror({ endTime }), {
      soundEnabled: false, autoBreak: true, breakDuration: 10,
    })).toBe(true);

    const widget = JSON.parse(localStorage.getItem(STORAGE_KEYS.pomodoroTimerState('pomodoro')));
    expect(widget).toMatchObject({
      phase: 'timer',
      preset: '25 min',
      duration: 1500,
      remaining: remainingOf(endTime),
      running: true,
      sessionType: 'focus',
      source: 'website',
      host: 'github.com',
      endTime,
    });

    const shared = JSON.parse(localStorage.getItem(STORAGE_KEYS.POMODORO));
    expect(shared).toMatchObject({
      running: true,
      remaining: remainingOf(endTime),
      total: 1500,
      preset: '25 min',
      sessionType: 'focus',
      source: 'website',
      host: 'github.com',
      soundEnabled: false,
      autoBreak: true,
      breakDuration: 10,
    });

    expect(chrome.storage.local.set).toHaveBeenCalledWith({
      um_notch_pomodoro: expect.objectContaining({ owner: 'app', id: 's1', source: 'website' }),
    });
  });

  it('dispatches the adopted event so mounted surfaces re-read the timer', () => {
    const seen = vi.fn();
    window.addEventListener(POMODORO_ADOPTED_EVENT, seen);

    adoptNotchPomodoro(mirror());

    expect(seen).toHaveBeenCalledTimes(1);
    window.removeEventListener(POMODORO_ADOPTED_EVENT, seen);
  });

  it('ignores sessions it does not own, that are not running, or that already ended', () => {
    expect(adoptNotchPomodoro(null)).toBe(false);
    expect(adoptNotchPomodoro(mirror({ owner: 'app' }))).toBe(false);
    expect(adoptNotchPomodoro(mirror({ running: false }))).toBe(false);
    expect(adoptNotchPomodoro(mirror({ endTime: Date.now() - 1 }))).toBe(false);
    expect(readPomodoro()).toBeNull();
  });

  it('does not replace a session this app already runs', () => {
    startPomodoro({ seconds: 1500, label: '25 min' });

    expect(adoptNotchPomodoro(mirror())).toBe(false);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.POMODORO)).source).toBe('canvas');
  });
});

describe('startPomodoro source', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.stubGlobal('chrome', {
      runtime: { id: 'test', sendMessage: vi.fn(() => Promise.resolve()) },
      storage: { local: { set: vi.fn() } },
    });
  });
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('records where the session started', () => {
    startPomodoro({ seconds: 1500, label: '25 min', source: SOURCE.WEBSITE });

    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.POMODORO)).source).toBe('website');
    expect(
      JSON.parse(localStorage.getItem(STORAGE_KEYS.pomodoroTimerState('pomodoro'))).source,
    ).toBe('website');
  });
});

describe('completePomodoro source tracking', () => {
  const seed = (overrides = {}) => {
    localStorage.setItem(STORAGE_KEYS.POMODORO, JSON.stringify({
      running: true,
      remaining: 25,
      endTime: Date.now() + 25_000,
      total: 1500,
      preset: '25 min',
      sessionType: 'focus',
      soundEnabled: true,
      autoBreak: false,
      breakDuration: 5,
      ...overrides,
    }));
  };

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.stubGlobal('chrome', {
      runtime: { id: 'test', sendMessage: vi.fn(() => Promise.resolve()) },
      storage: { local: { set: vi.fn() } },
    });
  });
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('files the session under where it finished, keeping where it started', () => {
    seed({ source: 'website', host: 'github.com' });

    completePomodoro(readPomodoro(), SOURCE.NOTE);

    expect(loadHistory()[0]).toMatchObject({
      completed: true,
      startedFrom: 'website',
      completedFrom: 'note',
      host: 'github.com',
    });
  });

  it('defaults both ends to the canvas when nothing is recorded', () => {
    seed();

    completePomodoro(readPomodoro());

    expect(loadHistory()[0]).toMatchObject({ startedFrom: 'canvas', completedFrom: 'canvas' });
  });

  it('carries the source into an auto-started break', () => {
    seed({ source: 'website', host: 'github.com', autoBreak: true });

    completePomodoro(readPomodoro(), SOURCE.FOCUS);

    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.POMODORO))).toMatchObject({
      sessionType: 'break',
      source: 'website',
      host: 'github.com',
    });
  });
});

describe('stopped sessions', () => {
  afterEach(() => localStorage.clear());

  it('do not extend the streak or today focus time', () => {
    const stopped = {
      id: 'a',
      preset: '25 min',
      duration: 1500,
      elapsed: 300,
      completedAt: Date.now(),
      type: 'focus',
      completed: false,
    };

    expect(focusStats([stopped]).streak).toBe(0);
    expect(focusStats([stopped]).today).toBe(0);
  });
});
