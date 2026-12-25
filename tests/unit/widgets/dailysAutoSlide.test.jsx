/** Auto-slide changes what is shown, not what is saved, and rests in a hidden tab. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { stubTextLayout } from '../helpers/textLayout.js';
import { dayIndex, dailysCacheKey } from '../../../app/widgets/dailys/useDailyPicks';
import { WidgetSizeContext } from '../../../app/widgets/WidgetSizeContext';
import { useWidgetInstancesStore } from '../../../app/store/useWidgetInstancesStore';

vi.mock('../../../app/widgets/dailys/useDailyJoke', () => ({ useDailyJoke: () => ({ joke: 'A joke.', loading: false }) }));
global.ResizeObserver = class { observe() { } unobserve() { } disconnect() { } };

import { Widget } from '../../../app/widgets/dailys/Widget';

const saved = () => useWidgetInstancesStore.getState().widgetSettings.dailys?.mode;
const show = () => render(
  <WidgetSizeContext.Provider value={{ cols: 2, rows: 2, tier: 'm' }}><Widget id="dailys" /></WidgetSizeContext.Provider>,
);
const shownMode = () => MODES.find((mode) => screen.getByLabelText(`Switch to ${mode}`).getAttribute('aria-current'));
const MODES = ['Quote', 'Joke', 'Fact'];
const wait = (ms) => act(() => { vi.advanceTimersByTime(ms); });
const hide = (hidden) => act(() => {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
  document.dispatchEvent(new Event('visibilitychange'));
});

beforeEach(() => {
  localStorage.clear();
  useWidgetInstancesStore.setState({ widgetSettings: {} });
  localStorage.setItem(dailysCacheKey(dayIndex()), JSON.stringify({
    quote: { text: 'Be brief.', author: 'Plato', category: 'x' }, fact: { text: 'Honey never spoils.', category: 'x' },
  }));
  stubTextLayout({ '.dailys-text-area': [190, 120], '.dailys-info': [122, 22] });
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  delete document.hidden;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Dailys auto-slide', () => {
  it('moves on every half minute without saving anything', () => {
    show();
    const before = useWidgetInstancesStore.getState().widgetSettings;
    wait(30_000);
    expect(shownMode()).toBe('Joke');
    wait(30_000);
    expect(shownMode()).toBe('Fact');
    expect(useWidgetInstancesStore.getState().widgetSettings).toBe(before);
  });

  it('waits while the tab is hidden', () => {
    show();
    hide(true);
    wait(120_000);
    expect(shownMode()).toBe('Quote');
    expect(vi.getTimerCount()).toBe(0);
    hide(false);
    wait(30_000);
    expect(shownMode()).toBe('Joke');
  });

  it('saves a mode picked by hand, also the one that was saved before', () => {
    show();
    wait(30_000);
    fireEvent.click(screen.getByLabelText('Switch to Quote'));
    expect(shownMode()).toBe('Quote');
    fireEvent.click(screen.getByLabelText('Switch to Fact'));
    expect(shownMode()).toBe('Fact');
    expect(saved()).toBe('fact');
  });

  it('shows a mode that was saved elsewhere', () => {
    show();
    wait(30_000);
    act(() => useWidgetInstancesStore.getState().updateWidgetSetting('dailys', 'mode', 'fact'));
    expect(shownMode()).toBe('Fact');
  });
});
