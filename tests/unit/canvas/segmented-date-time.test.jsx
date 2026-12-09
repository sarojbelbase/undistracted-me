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
 */

import React, { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

vi.mock('../../../app/store', () => ({
  useSettingsStore: vi.fn((selector) => {
    const state = { cardStyle: 'solid', mode: 'light' };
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
});
