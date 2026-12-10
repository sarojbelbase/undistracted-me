/**
 * Quick Tour: the step list, and the Date step that applies live.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TOUR_STEPS, tourVariantFor } from '../../../app/components/QuickTour/tourModel';
import { DateStep } from '../../../app/components/QuickTour/steps/DateStep';
import { WidgetsStep } from '../../../app/components/QuickTour/steps/WidgetsStep';
import { useSettingsStore } from '../../../app/store/useSettingsStore';

describe('tour steps', () => {
  it('the full tour asks about the date right after the look', () => {
    expect(TOUR_STEPS.full.map((s) => s.id)).toEqual(['look', 'date', 'widgets', 'profiles', 'moves', 'more']);
  });

  it('every step names the one after it', () => {
    const { full } = TOUR_STEPS;
    full.slice(0, -1).forEach((s, i) => expect(s.next).toBe(full[i + 1].label));
    expect(full.at(-1).next).toBeNull();
  });

  it('upgraders do not get the date step', () => {
    expect(tourVariantFor('4.5.0')).toBe('whatsnew');
    expect(TOUR_STEPS.whatsnew.map((s) => s.id)).toEqual(['profiles', 'more']);
  });
});

describe('DateStep', () => {
  beforeEach(() => {
    useSettingsStore.setState({ dateFormat: 'gregorian', clockFormat: '24h' });
  });

  it('switches the calendar to Bikram Sambat as soon as it is picked', () => {
    render(<DateStep />);
    fireEvent.click(screen.getByRole('radio', { name: 'Bikram Sambat (BS)' }));
    expect(useSettingsStore.getState().dateFormat).toBe('bikramSambat');
  });

  it('switches the clock to 12-hour', () => {
    render(<DateStep />);
    fireEvent.click(screen.getByRole('radio', { name: '12-hour' }));
    expect(useSettingsStore.getState().clockFormat).toBe('12h');
  });

  it('shows the other calendar under today', () => {
    render(<DateStep />);
    expect(document.querySelector('.qt2-preview__date').textContent).toMatch(/also .* BS$/);
  });
});

describe('WidgetsStep mini canvas', () => {
  it('draws a tile for each picked widget and says when nothing is picked', () => {
    const { rerender, container } = render(<WidgetsStep selected={new Set()} dispatch={() => {}} />);
    expect(container.querySelector('.qt2-canvas__empty')).toBeTruthy();
    rerender(<WidgetsStep selected={new Set(['clock', 'notes'])} dispatch={() => {}} />);
    expect(container.querySelectorAll('.qt2-canvas__tile')).toHaveLength(2);
  });
});
