// Calendar setting: the date in the other calendar, shown on hover.
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

let settings;
vi.mock('../../../app/widgets/useWidgetSettings', () => ({
  useWidgetSettings: () => [settings, vi.fn()],
}));
vi.mock('../../../app/widgets/BaseWidget', () => ({
  BaseWidget: ({ children }) => <div>{children}</div>,
}));
vi.mock('../../../app/hooks/useEvents', () => ({
  useEvents: () => [[{ id: 'e1', title: 'Dentist', startDate: '2026-12-24' }]],
  useGoogleCalendar: () => ({ gcalEvents: [], loading: false }),
}));
vi.mock('../../../app/hooks/useHolidays', () => ({
  useHolidays: () => ({ dates: new Set(), names: new Map(), intlDates: new Set(), intlNames: new Map() }),
}));

import { Widget } from '../../../app/widgets/calendar/Widget';
import { Settings } from '../../../app/widgets/calendar/Settings';
import { MONTH_NAMES } from '../../../app/constants';
import { adToBs } from '../../../app/utilities/nepaliDate';

const bsName = (y, m, d) => {
  const [year, month, day] = adToBs(y, m, d).split(' ').map(Number);
  return `${MONTH_NAMES[month - 1]} ${day}, ${year}`;
};

const hover = (date) => fireEvent.mouseEnter(screen.getByRole('button', { name: new RegExp(`Add event on ${date}`) }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-24T12:00:00+05:45'));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Calendar: the other date on hover', () => {
  it('shows the English date in the Nepali calendar, with the events', () => {
    settings = { calendarType: 'bs', showHolidays: true, showOtherDate: true };
    render(<Widget id="c" />);
    hover('2026-12-24');
    expect(screen.getByText('December 24, 2026')).toBeTruthy();
    expect(screen.getByText('Dentist')).toBeTruthy();
  });

  it('shows the Nepali date in the English calendar, on a day with nothing on it', () => {
    settings = { calendarType: 'ad', showHolidays: true, showOtherDate: true };
    render(<Widget id="c" />);
    hover('2026-12-23');
    expect(screen.getByText(bsName(2026, 12, 23))).toBeTruthy();
  });

  it('reads the Nepali date out with the day', () => {
    settings = { calendarType: 'ad', showHolidays: true, showOtherDate: true };
    render(<Widget id="c" />);
    expect(screen.getByRole('button', { name: `Add event on 2026-12-24, ${bsName(2026, 12, 24)}` })).toBeTruthy();
  });

  it('does not read the English date twice', () => {
    settings = { calendarType: 'bs', showHolidays: true, showOtherDate: true };
    render(<Widget id="c" />);
    expect(screen.getByRole('button', { name: 'Add event on 2026-12-24' })).toBeTruthy();
  });

  it('stays away when the setting is off', () => {
    settings = { calendarType: 'bs', showHolidays: true };
    render(<Widget id="c" />);
    hover('2026-12-24');
    expect(screen.queryByText('December 24, 2026')).toBeNull();
    expect(screen.getByText('Dentist')).toBeTruthy();
  });

  it('has a switch in the settings', () => {
    const onChange = vi.fn();
    render(<Settings calendarType="bs" showHolidays showOtherDate={false} onChange={onChange} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Other date on hover' }));
    expect(onChange).toHaveBeenCalledWith('showOtherDate', true);
  });
});
