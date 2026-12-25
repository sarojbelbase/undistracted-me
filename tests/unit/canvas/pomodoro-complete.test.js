/**
 * Tests for completePomodoro: the shared completion path used by Focus Mode
 * (LeftZone TickingPomodoro) and Note Mode (usePomodoroCompletion) to finish a
 * running session when the canvas widget is unmounted.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  completePomodoro,
  readPomodoro,
  loadHistory,
} from '../../../app/widgets/pomodoro/utils';
import { STORAGE_KEYS } from '../../../app/constants/storageKeys';

const seed = (overrides = {}) => {
  localStorage.setItem(
    STORAGE_KEYS.POMODORO,
    JSON.stringify({
      running: true,
      remaining: 25,
      endTime: Date.now() + 25_000,
      total: 1500,
      preset: '25 min',
      sessionType: 'focus',
      soundEnabled: true,
      autoBreak: true,
      breakDuration: 5,
      ...overrides,
    })
  );
  localStorage.setItem(
    STORAGE_KEYS.pomodoroTimerState('pomodoro'),
    JSON.stringify({
      phase: 'timer',
      preset: '25 min',
      duration: 1500,
      remaining: 25,
      running: true,
      sessionType: 'focus',
    })
  );
};

describe('readPomodoro', () => {
  it('keeps a session until its deadline, not half a second before', () => {
    seed({ endTime: Date.now() + 300 });
    expect(readPomodoro()?.remaining).toBe(1);
  });
});

describe('completePomodoro', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('chrome', {
      runtime: { id: 'test', sendMessage: vi.fn(() => Promise.resolve()) },
    });
  });
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('records history and clears keys for a focus session without auto-break', () => {
    seed({ autoBreak: false });
    const prev = readPomodoro();
    expect(prev).not.toBeNull();

    const result = completePomodoro(prev);

    expect(result).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.POMODORO)).toBeNull();
    expect(
      localStorage.getItem(STORAGE_KEYS.pomodoroTimerState('pomodoro'))
    ).toBeNull();

    const history = loadHistory();
    expect(history).toHaveLength(1);
    expect(history[0].type).toBe('focus');
    expect(history[0].duration).toBe(1500);
  });

  it('auto-starts a break for a focus session with autoBreak enabled', () => {
    seed({ autoBreak: true, breakDuration: 5 });
    const prev = readPomodoro();

    const result = completePomodoro(prev);

    expect(result).not.toBeNull();
    expect(result.sessionType).toBe('break');

    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEYS.POMODORO));
    expect(persisted.running).toBe(true);
    expect(persisted.sessionType).toBe('break');
    expect(persisted.total).toBe(300);

    const history = loadHistory();
    expect(history[0].type).toBe('focus');
  });

  it('clears keys (no auto-break) for a completed break session', () => {
    seed({
      sessionType: 'break',
      autoBreak: false,
      preset: '5 min break',
      total: 300,
    });
    const prev = readPomodoro();

    const result = completePomodoro(prev);

    expect(result).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.POMODORO)).toBeNull();

    const history = loadHistory();
    expect(history[0].type).toBe('break');
  });

  it('ignores autoBreak for a completed break session (never chains breaks)', () => {
    seed({ sessionType: 'break', autoBreak: true, preset: '5 min break', total: 300 });
    const prev = readPomodoro();

    const result = completePomodoro(prev);

    expect(result).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.POMODORO)).toBeNull();
    expect(loadHistory()[0].type).toBe('break');
  });

  it('persists soundEnabled=false into the auto-started break', () => {
    seed({ autoBreak: true, soundEnabled: false, breakDuration: 5 });
    const prev = readPomodoro();

    const result = completePomodoro(prev);

    expect(result).not.toBeNull();
    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEYS.POMODORO));
    expect(persisted.sessionType).toBe('break');
    expect(persisted.soundEnabled).toBe(false);
  });

  it('falls back to the default 5-minute break when breakDuration is 0', () => {
    seed({ autoBreak: true, breakDuration: 0 });
    const prev = readPomodoro();

    const result = completePomodoro(prev);

    expect(result).not.toBeNull();
    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEYS.POMODORO));
    expect(persisted.total).toBe(300);
  });

  it('does not crash when optional prev fields (autoBreak, breakDuration, preset) are missing', () => {
    seed({});
    const prev = readPomodoro();
    delete prev.autoBreak;
    delete prev.breakDuration;
    delete prev.soundEnabled;
    delete prev.preset;

    const result = completePomodoro(prev);

    expect(result).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.POMODORO)).toBeNull();
    expect(loadHistory()[0].preset).toBe('Custom');
  });

  it('throws on a null or undefined prev (production callers guard against it)', () => {
    expect(() => completePomodoro(null)).toThrow();
    expect(() => completePomodoro(undefined)).toThrow();
  });
});
