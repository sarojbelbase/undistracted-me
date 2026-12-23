/**
 * The English date follows the computer's time zone. The Nepali date keeps
 * Nepal time.
 *
 * What can go wrong:
 *  - "Today" computed in Nepal time (UTC+5:45) is tomorrow for anyone west of
 *    Nepal for part of the day: 1:15 PM onwards in New York.
 *  - The Date card only re-renders when its day key changes, so a key in the
 *    wrong time zone keeps yesterday's date on screen after local midnight.
 */
import React from 'react';
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { render, act, cleanup } from '@testing-library/react';

const ticks = vi.hoisted(() => new Set());
vi.mock('../../../app/utilities/sharedClock', () => ({
  onClockTick: (fn) => {
    ticks.add(fn);
    fn();
    return () => ticks.delete(fn);
  },
}));

import { getGregorianDateParts, getBikramSambatDateParts } from '../../../app/utilities';
import { getDateParts } from '../../../app/widgets/dateToday/utils';
import { buildCalendarData } from '../../../app/widgets/calendar/utils';
import { Widget as DateWidget } from '../../../app/widgets/dateToday/Widget';
import { Widget as CalendarWidget } from '../../../app/widgets/calendar/Widget';
import { useWidgetInstancesStore } from '../../../app/store/useWidgetInstancesStore';

// Monday 21 Dec 2026, 9:44 PM in Los Angeles. In Kathmandu it is already
// Tuesday 22 Dec (7 Poush 2083).
const EVENING_IN_LA = '2026-12-22T05:44:00Z';

let previousTz;
beforeAll(() => {
  previousTz = process.env.TZ;
  process.env.TZ = 'America/Los_Angeles';
});
afterAll(() => {
  if (previousTz === undefined) delete process.env.TZ;
  else process.env.TZ = previousTz;
});
afterEach(() => {
  cleanup();
  ticks.clear();
  vi.useRealTimers();
});

const at = (iso) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(iso));
};

describe('English date in the local time zone (Los Angeles)', () => {
  it('the test really runs in Los Angeles', () => {
    expect(new Date(EVENING_IN_LA).getDate()).toBe(21);
  });

  it('getGregorianDateParts returns the local day', () => {
    at(EVENING_IN_LA);
    expect(getGregorianDateParts()).toEqual({ dow: 'Monday', month: 'December', day: 21, year: 2026 });
  });

  it('getDateParts("en") returns the local day', () => {
    at(EVENING_IN_LA);
    expect(getDateParts('en')).toEqual({ weekday: 'Monday', month: 'December', day: '21', year: '2026' });
  });

  it('the AD calendar highlights the local day', () => {
    at(EVENING_IN_LA);
    const data = buildCalendarData('ad');
    expect(data.label).toBe('December');
    expect(data.days.filter((d) => d.isCurrent).map((d) => d.date)).toEqual([21]);
  });

  it('Nepali dates keep Nepal time', () => {
    at(EVENING_IN_LA);
    expect(getBikramSambatDateParts()).toEqual({ dow: 'Tuesday', month: 'Poush', day: 7, year: 2083 });
    expect(getDateParts('ne')).toMatchObject({ weekday: 'Tuesday', month: 'Poush', day: '07', year: '2083' });
    const bs = buildCalendarData('bs');
    expect(bs.days.filter((d) => d.isCurrent).map((d) => d.date)).toEqual([7]);
  });

  it('the Date card rolls over at local midnight', () => {
    // 11:59:30 PM Sunday 20 Dec in Los Angeles, early afternoon 21 Dec in Nepal.
    at('2026-12-21T07:59:30Z');
    const { container } = render(<DateWidget id="dateToday" />);
    expect(container.textContent).toContain('Sunday');
    expect(container.textContent).toContain('20');

    act(() => {
      vi.setSystemTime(new Date('2026-12-21T08:00:30Z'));
      ticks.forEach((fn) => fn());
    });

    expect(container.textContent).toContain('Monday');
    expect(container.textContent).toContain('21');
  });

  it('switching the card to Nepali redraws it the same day', () => {
    at('2026-12-21T12:00:00Z');
    const { container } = render(<DateWidget id="dateToday" />);
    expect(container.textContent).toContain('December');

    act(() => {
      useWidgetInstancesStore.getState().updateWidgetSetting('dateToday', 'language', 'ne');
    });

    expect(container.textContent).toContain('Poush');
  });
});

describe('the Nepali calendar in a tab left open', () => {
  it('moves today when the day turns in Nepal, not on this computer', () => {
    at('2026-12-21T18:10:00Z'); // 10:10 AM in Los Angeles, 11:55 PM in Kathmandu
    const { container } = render(<CalendarWidget />);
    const today = () => container.querySelector('.cal-day-cell--today')?.textContent;
    const before = today();

    act(() => {
      vi.setSystemTime(new Date('2026-12-21T18:20:00Z')); // 12:05 AM in Kathmandu
      ticks.forEach((tick) => tick());
    });

    expect(before).toBeTruthy();
    expect(today()).not.toBe(before);
  });
});
