/**
 * The calendar and time format of one widget, what they store, and the words and
 * marks that follow from them.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, renderHook, screen, fireEvent, cleanup } from '@testing-library/react';
import { useSettingsStore } from '../../../app/store/useSettingsStore';
import { useWidgetInstancesStore } from '../../../app/store/useWidgetInstancesStore';
import { useClockFormat } from '../../../app/widgets/clock/useClockFormat';
import { minutesAhead } from '../../../app/widgets/clock/utils';
import { CLOCK_COPY } from '../../../app/widgets/clock/copy';
import { Settings as DateSettings } from '../../../app/widgets/dateToday/Settings';
import { Settings as NotesSettings } from '../../../app/widgets/notes/Settings';
import { Widget as Calendar } from '../../../app/widgets/calendar/Widget';
import { WidgetSizeContext } from '../../../app/widgets/WidgetSizeContext';

global.ResizeObserver = class { observe() { } unobserve() { } disconnect() { } };

beforeEach(() => {
  localStorage.clear();
  useSettingsStore.setState({ clockFormat: '24h', dateFormat: 'gregorian' });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('time format', () => {
  it.each([['system', '24h'], [undefined, '24h'], ['12h', '12h'], ['24h', '24h']])('%s reads as %s', (stored, shown) => {
    expect(renderHook(() => useClockFormat(stored)).result.current).toBe(shown);
  });

  it('follows Settings', () => {
    useSettingsStore.setState({ clockFormat: '12h' });
    expect(renderHook(() => useClockFormat('system')).result.current).toBe('12h');
  });
});

describe('offset of another city', () => {
  it('is said in words', () => {
    expect(CLOCK_COPY.extra.offset(-585)).toBe('9h 45m behind');
    expect(CLOCK_COPY.extra.offset(180)).toBe('3h ahead');
    expect(CLOCK_COPY.extra.offset(45)).toBe('45m ahead');
    expect(CLOCK_COPY.extra.offset(0)).toBe('Same time');
  });

  it('is nothing for an unknown zone', () => {
    expect(minutesAhead('Nowhere/Here')).toBe(0);
  });
});

describe('what an explicit calendar stores', () => {
  const pick = (name) => fireEvent.click(screen.getByRole('radio', { name }));

  it('keeps the old values of Date Today and writes the new choice as "system"', () => {
    const onChange = vi.fn();
    render(<DateSettings language="ne" onChange={onChange} />);
    expect(screen.getByRole('radio', { name: 'Nepali (BS)' }).getAttribute('aria-checked')).toBe('true');
    pick('English (AD)');
    pick('Follow Settings');
    expect(onChange.mock.calls).toEqual([['language', 'en'], ['language', 'system']]);
  });

  it('keeps the old values of Notes', () => {
    const onChange = vi.fn();
    render(<NotesSettings showClock showWeather dateFormat="bikramSambat" onChange={onChange} />);
    pick('English (AD)');
    expect(onChange).toHaveBeenCalledWith('dateFormat', 'gregorian');
  });

  it('hides the calendar of Notes while no date is shown', () => {
    render(<NotesSettings showClock={false} showWeather dateFormat="system" onChange={vi.fn()} />);
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });
});

describe('Calendar 1x1', () => {
  const dots = () => {
    vi.useFakeTimers({ now: new Date(2026, 8, 16, 9), toFake: ['Date'] }); // Wednesday
    useWidgetInstancesStore.getState().updateWidgetSetting('cal', 'calendarType', 'ad');
    const { container } = render(<WidgetSizeContext.Provider value={{ cols: 1, rows: 1, tier: 'xs' }}><Calendar id="cal" /></WidgetSizeContext.Provider>);
    return { container, days: [...container.querySelectorAll('.um-minimonth__day')] };
  };
  const has = (day, kind) => day.classList.contains(`um-minimonth__day--${kind}`);

  it('names the month and the date, marks today, weekends and the days gone', () => {
    const { container, days } = dots();
    expect(container.querySelector('.um-minimonth__title').textContent).toBe('September 16');
    expect(days).toHaveLength(30);
    expect(has(days[15], 'today')).toBe(true);
    // 5, 6 and 19 September 2026 are a Saturday, a Sunday and a Saturday.
    expect([days[4], days[5], days[18]].every((day) => has(day, 'weekend'))).toBe(true);
    expect(has(days[16], 'weekend')).toBe(false);
    expect(has(days[14], 'past')).toBe(true);
    expect(has(days[15], 'past') || has(days[16], 'past')).toBe(false);
  });
});
