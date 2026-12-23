/**
 * Quick Tour: the step list, the Date step that applies live, the starter sets
 * of the Widgets step, and what Finish and Skip do with them.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { QuickTour } from '../../../app/components/QuickTour';
import {
  TOUR_STEPS,
  WIDGET_SETS,
  commitTour,
  initTourState,
  tourOutcome,
  tourReducer,
  tourVariantFor,
  widgetsFor,
} from '../../../app/components/QuickTour/tourModel';
import { DateStep } from '../../../app/components/QuickTour/steps/DateStep';
import { WidgetsStep } from '../../../app/components/QuickTour/steps/WidgetsStep';
import { useSettingsStore } from '../../../app/store/useSettingsStore';
import { useWidgetInstancesStore } from '../../../app/store/useWidgetInstancesStore';
import { defaultWidgetInstances } from '../../../app/store/seedWidgetInstances';
import { WIDGET_REGISTRY } from '../../../app/widgets';
import { track } from '../../../app/utilities/telemetry';

vi.mock('../../../app/utilities/telemetry', async (importOriginal) => ({
  ...(await importOriginal()),
  track: vi.fn(),
}));

const putOnCanvas = (instances) => useWidgetInstancesStore.setState({ instances });
const slots = (...types) => types.map((type) => ({ id: type, type }));
const onCanvas = () => useWidgetInstancesStore.getState().instances.map((i) => i.type);
const pick = (state, set) => tourReducer(state, { type: 'pickSet', set });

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

describe('starter sets', () => {
  it('only name widgets that exist', () => {
    const known = new Set(WIDGET_REGISTRY.map((w) => w.type));
    WIDGET_SETS.forEach((s) => s.types.forEach((t) => expect(known.has(t), `${s.id}: ${t}`).toBe(true)));
  });

  it('a fresh canvas opens on the set it already shows', () => {
    putOnCanvas(defaultWidgetInstances());
    const state = initTourState();
    expect(state.widgetSet).toBe('everyday');
    expect(widgetsFor(state).map((w) => w.type).sort()).toEqual(onCanvas().sort());
  });

  it('a canvas that is still being seeded opens on the set it is about to show', () => {
    putOnCanvas([]); // first run, and the tour loaded before the canvas did
    expect(initTourState().widgetSet).toBe('everyday');
  });

  it('a canvas that matches no set opens on "current"', () => {
    putOnCanvas(slots('clock', 'stock'));
    expect(initTourState().widgetSet).toBe('current');
  });
});

describe('WidgetsStep', () => {
  const names = () => screen.getAllByRole('radio').map((r) => r.textContent);

  it('asks one question: a few sets, a tile per widget and their names', () => {
    putOnCanvas(defaultWidgetInstances());
    const { rerender, container } = render(<WidgetsStep selection={initTourState()} dispatch={() => {}} />);
    expect(names()).toEqual(['Minimal', 'Everyday', 'Planner']);
    expect(screen.getByRole('radio', { name: 'Everyday' }).getAttribute('aria-checked')).toBe('true');

    rerender(<WidgetsStep selection={pick(initTourState(), 'minimal')} dispatch={() => {}} />);
    expect(screen.getByRole('radio', { name: 'Minimal' }).getAttribute('aria-checked')).toBe('true');
    expect(container.querySelectorAll('.qt2-canvas__tile')).toHaveLength(2);
    expect(screen.getByText('Clock and Date Today')).toBeTruthy();
  });

  it('tells the tour which set was picked', () => {
    putOnCanvas(defaultWidgetInstances());
    const dispatch = vi.fn();
    render(<WidgetsStep selection={initTourState()} dispatch={dispatch} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Planner' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'pickSet', set: 'planner' });
  });

  it('offers a custom canvas first, and keeps offering it after another pick', () => {
    putOnCanvas([...slots('clock', 'stock'), { id: 'clock_2', type: 'clock' }]);
    const state = initTourState();
    const { rerender } = render(<WidgetsStep selection={state} dispatch={() => {}} />);
    expect(names()).toEqual(['Yours', 'Minimal', 'Everyday', 'Planner']);
    expect(screen.getByRole('radio', { name: 'Yours' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Keeps your canvas as it is')).toBeTruthy();

    rerender(<WidgetsStep selection={pick(state, 'minimal')} dispatch={() => {}} />);
    expect(names()).toContain('Yours');
  });

  it('draws at most six tiles of a big canvas and counts the rest', () => {
    putOnCanvas(slots('clock', 'stock', 'notes', 'tasks', 'rss', 'dailys', 'events', 'progress'));
    const { container } = render(<WidgetsStep selection={initTourState()} dispatch={() => {}} />);
    expect(container.querySelectorAll('.qt2-canvas__tile')).toHaveLength(6);
    expect(container.querySelector('.qt2-canvas').textContent).toContain('+2');
  });
});

describe('commitTour', () => {
  it('swaps to the picked set and leaves shared widgets where they are', () => {
    putOnCanvas([{ id: 'clock_7', type: 'clock' }, ...slots('weather', 'stock')]);
    commitTour(pick(initTourState(), 'planner'), 'full');
    expect(onCanvas().sort()).toEqual(['calendar', 'clock', 'events', 'notes', 'tasks']);
    expect(useWidgetInstancesStore.getState().instances[0].id).toBe('clock_7');
  });

  it('does nothing when no other set was picked, even if the canvas changed meanwhile', () => {
    putOnCanvas(defaultWidgetInstances());
    const state = initTourState();
    putOnCanvas(slots('stock')); // edited in another tab while the tour was open
    commitTour(pick(pick(state, 'minimal'), 'everyday'), 'full');
    expect(onCanvas()).toEqual(['stock']);
  });

  it('never touches widgets for upgraders, who do not see the step', () => {
    putOnCanvas(slots('stock'));
    commitTour(pick(initTourState(), 'minimal'), 'whatsnew');
    expect(onCanvas()).toEqual(['stock']);
  });
});

describe('QuickTour', () => {
  const wait = (ms) => act(() => vi.advanceTimersByTime(ms));
  const press = (name) => {
    fireEvent.click(screen.getByRole('button', { name }));
    wait(400);
  };
  const openOnWidgets = () => {
    render(<QuickTour />);
    wait(600);
    press('Next: Date');
    press('Next: Widgets');
  };
  const sent = (event) => track.mock.calls.find(([name]) => name === event)?.[1];

  beforeEach(() => {
    vi.useFakeTimers();
    track.mockClear();
    useSettingsStore.setState({ quickTourSeenVersion: null });
    putOnCanvas(defaultWidgetInstances());
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('Finish puts the picked set on the canvas and reports it by id, with counts only', () => {
    openOnWidgets();
    fireEvent.click(screen.getByRole('radio', { name: 'Minimal' }));
    ['Next: Profiles', 'Next: Moving around', 'Next: More', 'Finish'].forEach(press);

    expect(onCanvas().sort()).toEqual(['clock', 'dateToday']);
    expect(sent('quick_tour_completed')).toEqual({
      variant: 'full', step: 'more', widget_set: 'minimal', widgets: 2, profiles: 0,
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Finish never empties a first-run canvas that was seeded after the tour loaded', () => {
    putOnCanvas([]);
    openOnWidgets();
    act(() => putOnCanvas(defaultWidgetInstances()));
    const seeded = onCanvas();
    ['Next: Profiles', 'Next: Moving around', 'Next: More', 'Finish'].forEach(press);

    expect(seeded.length).toBeGreaterThan(0);
    expect(onCanvas()).toEqual(seeded);
  });

  it('Skip leaves the canvas alone', () => {
    const before = onCanvas();
    openOnWidgets();
    fireEvent.click(screen.getByRole('radio', { name: 'Minimal' }));
    press('Skip tour');

    expect(onCanvas()).toEqual(before);
    expect(sent('quick_tour_skipped')).toMatchObject({ step: 'widgets', widget_set: 'minimal' });
  });

  it('upgraders report no set, because they were not asked', () => {
    expect(tourOutcome(initTourState(), 'whatsnew')).not.toHaveProperty('widget_set');
  });
});
