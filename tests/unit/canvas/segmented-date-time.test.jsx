/**
 * Render tests for the shared SegmentedDateTime picker.
 *
 * What can go wrong:
 *  - Auto-advance moves only the highlight, not keyboard focus, so every digit
 *    typed after an advance lands on the previous segment (typing 01/20/2026
 *    all went to the month).
 *  - Arrow keys move the highlight without moving focus, the same failure.
 *  - A single-digit month/day/hour above the ambiguous threshold must commit
 *    and advance (`9` means September, not `09` waiting for a second digit).
 *  - datetime mode must hand off from the year segment to the hour segment.
 *  - Escape in the open picker reaches the dialog around it and closes both.
 *  - In time mode the date segments still take a Tab stop nobody can see.
 *  - Words typed into the picker leave half a reading behind: Escape or words that
 *    say nothing must put back what was there.
 */

import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

// The clock setting each test runs under; the app's default is 24-hour.
let clockFormat = '12h';
vi.mock('../../../app/store', () => ({
  useSettingsStore: vi.fn((selector) => {
    const state = { cardStyle: 'solid', mode: 'light', clockFormat };
    return selector ? selector(state) : state;
  }),
}));

import { SegmentedDateTime } from '../../../app/components/ui/SegmentedDateTime';

function Harness({ mode = 'date', initialDate = '2026-12-09', initialTime = '' }) {
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState(initialTime);
  return (
    <SegmentedDateTime
      mode={mode}
      date={date}
      onDateChange={setDate}
      time={time}
      onTimeChange={setTime}
    />
  );
}

const segments = (label) => within(screen.getByRole('group', { name: label })).getAllByRole('button');

/** Type on whatever segment currently has focus, like a real keyboard would. */
const typeDigits = (digits) => {
  for (const key of digits) fireEvent.keyDown(document.activeElement, { key });
};

describe('SegmentedDateTime focus handling', () => {
  beforeEach(() => {
    clockFormat = '12h';
  });

  it('advances focus through month, day and year while typing MM, DD, YYYY', () => {
    render(<Harness />);
    const [month, day, year] = segments('Date');

    month.focus();
    typeDigits('01202026');

    expect(month.textContent).toBe('Jan');
    expect(day.textContent).toBe('20');
    expect(year.textContent).toBe('2026');
    expect(document.activeElement).toBe(year);
  });

  it('commits a single-digit month above 1 and advances to the day', () => {
    render(<Harness />);
    const [month, day] = segments('Date');

    month.focus();
    typeDigits('9');

    expect(month.textContent).toBe('Sep');
    expect(document.activeElement).toBe(day);
  });

  it('moves focus with ArrowRight and ArrowLeft', () => {
    render(<Harness />);
    const [month, day, year] = segments('Date');

    month.focus();
    fireEvent.keyDown(document.activeElement, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(day);

    fireEvent.keyDown(document.activeElement, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(year);

    fireEvent.keyDown(document.activeElement, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(day);
  });

  it('hands off from the year to the hour in datetime mode', () => {
    render(<Harness mode="datetime" />);
    const [month, , year, hour, minute, ampm] = segments('Date and Time');

    month.focus();
    typeDigits('01012026');
    expect(year.textContent).toBe('2026');
    expect(document.activeElement).toBe(hour);

    typeDigits('1030');
    expect(hour.textContent).toBe('10');
    expect(minute.textContent).toBe('30');
    expect(document.activeElement).toBe(ampm);
  });

  it('closes only the picker on Escape, not the dialog around it', () => {
    const onKeyDown = vi.fn();
    document.addEventListener('keydown', onKeyDown);
    render(<Harness mode="time" initialTime="09:00" />);

    const [hour] = segments('Time');
    fireEvent.click(hour);
    expect(screen.getByRole('button', { name: 'Minute' })).toBeTruthy();
    fireEvent.keyDown(hour, { key: 'Escape' });
    expect(screen.queryByRole('button', { name: 'Minute' })).toBeNull();
    expect(onKeyDown).not.toHaveBeenCalled();

    fireEvent.keyDown(hour, { key: 'Escape' });
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', onKeyDown);
  });

  it('offers only hour, minute and AM or PM in time mode', () => {
    render(<Harness mode="time" initialTime="09:00" />);
    expect(segments('Time').map((b) => b.textContent)).toEqual(['09', '00', 'AM']);
  });
});

describe('SegmentedDateTime on a 24-hour clock', () => {
  beforeEach(() => {
    clockFormat = '24h';
  });

  const values = () => segments('Time').map((b) => b.textContent);

  it('shows 00 to 23 and no AM or PM', () => {
    render(<Harness mode="time" initialTime="21:00" />);
    expect(values()).toEqual(['21', '00']);
  });

  it('takes a two-digit hour and then the minute', () => {
    render(<Harness mode="time" initialTime="09:00" />);
    const [hour, minute] = segments('Time');

    hour.focus();
    typeDigits('2145');

    expect(values()).toEqual(['21', '45']);
    expect(document.activeElement).toBe(minute);
  });

  it('commits an hour that cannot be the start of a longer one', () => {
    render(<Harness mode="time" initialTime="09:00" />);
    const [hour, minute] = segments('Time');

    hour.focus();
    typeDigits('7');

    expect(hour.textContent).toBe('07');
    expect(document.activeElement).toBe(minute);
  });

  it('wraps from 23 to 00 with the arrow keys', () => {
    render(<Harness mode="time" initialTime="23:15" />);
    const [hour] = segments('Time');

    hour.focus();
    fireEvent.keyDown(hour, { key: 'ArrowUp' });
    expect(values()).toEqual(['00', '15']);
    fireEvent.keyDown(hour, { key: 'ArrowDown' });
    expect(values()).toEqual(['23', '15']);
  });

  it('offers every hour of the day in the picker', () => {
    render(<Harness mode="time" initialTime="09:00" />);
    fireEvent.click(segments('Time')[0]);

    expect(screen.queryByRole('button', { name: 'PM' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '21' }));
    expect(values()).toEqual(['21', '00']);
  });
});

describe('a day without a year', () => {
  const day = (name) => screen.getByRole('button', { name });

  it('has a month and a day and stops at the day', () => {
    render(<Harness mode="day" initialDate="2000-12-09" />);
    expect(day('Dec')).toBeInTheDocument();
    expect(day('09')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '2000' })).toBeNull();
    day('09').focus();
    fireEvent.keyDown(day('09'), { key: 'ArrowRight' });
    expect(day('09')).toHaveFocus();
  });

  it('takes February 29, whatever this year is', () => {
    const onDateChange = vi.fn();
    render(<SegmentedDateTime mode="day" date="2000-02-01" onDateChange={onDateChange} />);
    fireEvent.click(day('Feb'));
    fireEvent.click(day('29'));
    expect(onDateChange).toHaveBeenCalledWith('2000-02-29');
  });
});

describe('SegmentedDateTime, written in words', () => {
  beforeEach(() => {
    clockFormat = '24h';
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-25T10:30:00') });
  });
  afterEach(() => vi.useRealTimers());

  const field = () => screen.getByRole('textbox', { name: /^Type/ });
  const write = (value) => fireEvent.change(field(), { target: { value } });
  const shown = (label = 'Date and Time') => segments(label).map((b) => b.textContent).join(' ');
  const open = (props) => {
    render(<Harness mode="datetime" initialDate="2026-12-09" initialTime="08:00" {...props} />);
    fireEvent.click(segments('Date and Time')[0]);
  };

  it('fills the date and the time while it is written', () => {
    open();
    write('Jan 31st 4.45pm');
    expect(shown()).toBe('Jan 31 2027 16 45');
  });

  it('leaves the day alone when only a time is said', () => {
    open();
    write('5pm');
    expect(shown()).toBe('Dec 09 2026 17 00');
  });

  it('puts back what was there when the words say nothing, and says so', () => {
    open();
    write('dec 12');
    write('dec 12 and then some');
    write('nonsense');
    expect(shown()).toBe('Dec 09 2026 08 00');
    expect(screen.getByRole('status')).toHaveTextContent('Try "Jan 31 5pm"');
  });

  it('puts it back on Escape, keeps it on Enter', () => {
    open();
    write('tomorrow');
    fireEvent.keyDown(field(), { key: 'Escape' });
    expect(shown()).toBe('Dec 09 2026 08 00');
    expect(screen.queryByRole('textbox')).toBeNull();

    fireEvent.click(segments('Date and Time')[0]);
    write('tomorrow');
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(shown()).toBe('Dec 26 2026 08 00');
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('opens the field with a letter typed on a part of the date', () => {
    render(<Harness />);
    const [month] = segments('Date');
    month.focus();
    fireEvent.keyDown(month, { key: 't' });
    expect(field()).toHaveValue('t');
    expect(document.activeElement).toBe(field());
  });

  it('reads what is pasted on the field', () => {
    render(<Harness />);
    const [month] = segments('Date');
    month.focus();
    fireEvent.paste(month, { clipboardData: { getData: () => '31 Jan' } });
    expect(shown('Date')).toBe('Jan 31 2027');
  });
});
