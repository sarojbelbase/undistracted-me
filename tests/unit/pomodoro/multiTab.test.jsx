/**
 * Every open tab counts the same focus session down. It has to end once, and a
 * pause or a reset made in one tab has to hold in all of them.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, within, cleanup } from '@testing-library/react';
import React from 'react';
import { Widget } from '../../../app/widgets/pomodoro/Widget';
import { LeftZone } from '../../../app/components/FocusMode/zones/LeftZone';
import { completePomodoro, readPomodoro, loadHistory } from '../../../app/widgets/pomodoro/utils';
import { playChime } from '../../../app/widgets/pomodoro/chime';
import { useSettingsStore } from '../../../app/store/useSettingsStore';
import { STORAGE_KEYS } from '../../../app/constants/storageKeys';

const settings = vi.hoisted(() => ({ current: {} }));
const rain = vi.hoisted(() => ({ play: vi.fn(), pause: vi.fn(), audioRef: () => {} }));

vi.mock('../../../app/widgets/pomodoro/chime', () => ({ playChime: vi.fn(), playBreakChime: vi.fn() }));
vi.mock('../../../app/hooks/useRainStream', () => ({ useRainStream: () => rain }));
vi.mock('../../../app/widgets/useWidgetSettings', () => ({
  useWidgetSettings: () => [settings.current, () => {}],
}));
vi.mock('../../../app/widgets/BaseWidget', () => ({
  BaseWidget: ({ children }) => <div data-testid="tab">{children}</div>,
}));

const TIMER = STORAGE_KEYS.pomodoroTimerState('pomodoro');
const SHARED = STORAGE_KEYS.POMODORO;
const read = (key) => JSON.parse(localStorage.getItem(key));

/** The two records a running session keeps. */
function store(ms, over = {}) {
  const endTime = Date.now() + ms;
  const base = { preset: '25 min', running: true, sessionType: 'focus', endTime };
  localStorage.setItem(TIMER, JSON.stringify({ ...base, phase: 'timer', duration: 1500, remaining: Math.ceil(ms / 1000) }));
  localStorage.setItem(SHARED, JSON.stringify({ ...base, total: 1500, soundEnabled: true, autoBreak: false, ...over }));
  return endTime;
}

/** A write made by another tab, as this one hears of it. */
const otherTab = (write) => act(() => {
  write();
  window.dispatchEvent(new StorageEvent('storage', { key: TIMER }));
});

const wait = (seconds) => act(() => { vi.advanceTimersByTime(seconds * 1000); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T10:00:00.250Z'));
  localStorage.clear();
  settings.current = { soundEnabled: true, autoBreak: false, breakDuration: 5, rainSound: false };
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('a session that was just started', () => {
  it('shows the picked time for a full second, never more', () => {
    render(<Widget />);
    fireEvent.click(screen.getByText('25 min'));
    expect(screen.getByText('25:00')).toBeTruthy();
    wait(0.9);
    expect(screen.getByText('25:00')).toBeTruthy();
    wait(1);
    expect(screen.getByText('24:59')).toBeTruthy();
  });
});

describe('one end for all tabs', () => {
  it('chimes and records once with two tabs open', () => {
    store(3000);
    render(<><Widget /><Widget /></>);
    wait(6);

    expect(playChime).toHaveBeenCalledTimes(1);
    expect(loadHistory()).toHaveLength(1);
    expect(screen.getAllByText('Session complete')).toHaveLength(2);
  });

  it('keeps the note on the one record, whichever tab it was typed in', () => {
    store(3000);
    render(<><Widget /><Widget /></>);
    wait(6);
    const [first, second] = screen.getAllByTestId('tab');
    fireEvent.change(within(second).getByLabelText('Session note'), { target: { value: 'wrote tests' } });
    fireEvent.click(within(second).getByText('Done'));
    fireEvent.click(within(first).getByText('Done'));

    expect(loadHistory()).toHaveLength(1);
    expect(loadHistory()[0].note).toBe('wrote tests');
  });

  it('does not chime again when Focus Mode ended it first', () => {
    store(3000);
    const prev = readPomodoro();
    render(<Widget />);
    vi.setSystemTime(Date.now() + 4000);
    act(() => { completePomodoro(prev, 'focus'); });
    wait(3);

    expect(playChime).toHaveBeenCalledTimes(1);
    expect(loadHistory()).toHaveLength(1);
  });

  it('starts one break with automatic breaks on', () => {
    settings.current = { ...settings.current, autoBreak: true };
    store(3000, { autoBreak: true });
    render(<><Widget /><Widget /></>);
    // In two goes: the break is staged once the end of the session has rendered.
    wait(6);
    wait(2);

    expect(playChime).toHaveBeenCalledTimes(1);
    expect(loadHistory()).toHaveLength(1);
    expect(read(TIMER)).toMatchObject({ sessionType: 'break', running: true });
  });
});

describe('a pause or a reset in another tab', () => {
  it('holds a pause', () => {
    store(60_000);
    render(<Widget />);
    otherTab(() => {
      localStorage.setItem(TIMER, JSON.stringify({ phase: 'timer', preset: '25 min', duration: 1500, remaining: 40, running: false, sessionType: 'focus' }));
      localStorage.removeItem(SHARED);
    });
    wait(90);

    expect(screen.getByLabelText('Start timer')).toBeTruthy();
    expect(screen.getByText('00:40')).toBeTruthy();
    expect(read(TIMER).running).toBe(false);
    expect(localStorage.getItem(SHARED)).toBeNull();
    expect(playChime).not.toHaveBeenCalled();
  });

  it('holds a reset to the start', () => {
    store(60_000);
    render(<Widget />);
    otherTab(() => {
      localStorage.removeItem(TIMER);
      localStorage.removeItem(SHARED);
    });
    wait(90);

    expect(screen.getByText('Focus timer')).toBeTruthy();
    expect(localStorage.getItem(TIMER)).toBeNull();
    expect(playChime).not.toHaveBeenCalled();
    expect(loadHistory()).toHaveLength(0);
  });

  it('takes over a session started there, without its rain', () => {
    settings.current = { ...settings.current, rainSound: true };
    render(<Widget />);
    otherTab(() => { store(5000); });
    expect(screen.getByLabelText('Pause timer')).toBeTruthy();
    wait(8);

    expect(rain.play).not.toHaveBeenCalled();
    expect(playChime).toHaveBeenCalledTimes(1);
    expect(loadHistory()).toHaveLength(1);
  });

  it('keeps its rain when another tab only opens on the same session', () => {
    settings.current = { ...settings.current, rainSound: true };
    render(<Widget />);
    fireEvent.click(screen.getByText('25 min'));
    rain.pause.mockClear();
    otherTab(() => localStorage.setItem(TIMER, localStorage.getItem(TIMER)));
    wait(2);

    expect(rain.play).toHaveBeenCalledTimes(1);
    expect(rain.pause).not.toHaveBeenCalled();
  });
});

describe('the deadline other tabs go by', () => {
  it('is kept as it was stored', () => {
    const endTime = store(10_600);
    render(<Widget />);
    wait(6);

    expect(read(TIMER).endTime).toBe(endTime);
    expect(read(SHARED).endTime).toBe(endTime);
  });

  it('is not written again while the timer only counts down', () => {
    store(60_000);
    render(<Widget />);
    const write = vi.spyOn(localStorage, 'setItem');
    wait(20);

    expect(write).not.toHaveBeenCalled();
  });

  it('is left for the tab still counting it when another opens after the end', () => {
    store(-200);
    render(<Widget />);

    expect(localStorage.getItem(SHARED)).not.toBeNull();
  });
});

describe('Focus Mode', () => {
  beforeEach(() => {
    useSettingsStore.setState({
      focusPanels: { pomodoro: true, event: false, occasion: false, stock: false, spotify: false },
    });
  });

  it('ends a session in a hidden tab', () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    store(3000);
    render(<LeftZone />);
    wait(6);

    expect(playChime).toHaveBeenCalledTimes(1);
    expect(loadHistory()).toHaveLength(1);
  });

  it('does not end a session that another tab paused', () => {
    store(3000);
    render(<LeftZone />);
    localStorage.removeItem(SHARED);
    wait(6);

    expect(playChime).not.toHaveBeenCalled();
    expect(loadHistory()).toHaveLength(0);
  });

  it('leaves alone a session paused since it was read', () => {
    store(60_000);
    const prev = readPomodoro();
    localStorage.removeItem(SHARED);
    completePomodoro(prev, 'note');

    expect(playChime).not.toHaveBeenCalled();
    expect(loadHistory()).toHaveLength(0);
  });
});
