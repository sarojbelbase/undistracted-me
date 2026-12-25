/** Saved JSON of the wrong shape must not take the page down. */
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, renderHook, act, cleanup } from '@testing-library/react';
import { STORAGE_KEYS } from '../../../app/constants/storageKeys';

const grid = vi.hoisted(() => ({ layouts: null }));
vi.mock('react-grid-layout', () => ({
  Responsive: ({ layouts }) => {
    grid.layouts = layouts;
    return null;
  },
  useContainerWidth: () => ({ width: 1440, containerRef: { current: null }, mounted: true }),
}));

afterEach(() => { cleanup(); localStorage.clear(); });

const WRONG = ['{"a":1}', '"text"', '7', 'null', '{broken'];
const MIXED = JSON.stringify([null, 3, 'x', { id: 1, title: 'kept' }]);

describe('events', () => {
  const load = async (raw) => {
    localStorage.setItem(STORAGE_KEYS.EVENTS, raw);
    vi.resetModules();
    const { useEvents } = await import('../../../app/hooks/useEvents');
    return renderHook(() => useEvents()).result;
  };

  it.each(WRONG)('starts empty from %s', async (raw) => {
    const events = await load(raw);
    expect(events.current[0]).toEqual([]);
    act(() => events.current[1]({ id: 2, title: 'new' }));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.EVENTS))).toEqual([{ id: 2, title: 'new' }]);
  });

  it('leaves out what is not an event', async () => {
    expect((await load(MIXED)).current[0]).toEqual([{ id: 1, title: 'kept' }]);
  });
});

describe('own countdowns', () => {
  it.each(WRONG)('are none from %s', async (raw) => {
    const { loadCustom } = await import('../../../app/widgets/countdown/utils');
    localStorage.setItem(STORAGE_KEYS.COUNTDOWN_EVENTS, raw);
    expect(loadCustom()).toEqual([]);
  });

  it('leaves out what is not a countdown', async () => {
    const { loadCustom } = await import('../../../app/widgets/countdown/utils');
    localStorage.setItem(STORAGE_KEYS.COUNTDOWN_EVENTS, MIXED);
    expect(loadCustom()).toEqual([{ id: 1, title: 'kept' }]);
  });
});

describe('grid layout', () => {
  it.each([
    { lg: {} },
    { lg: 'x', md: 5 },
    { lg: [null, 3] },
    { lg: null, xxs: { i: 'clock' } },
  ])('still draws every card from %j', async (saved) => {
    const { WidgetGrid } = await import('../../../app/widgets/WidgetGrid');
    localStorage.setItem(STORAGE_KEYS.WIDGET_LAYOUT, JSON.stringify(saved));
    render(<WidgetGrid instances={[{ id: 'clock', type: 'clock' }]} onRemoveInstance={() => {}} />);
    expect(grid.layouts.lg.map((l) => l.i)).toEqual(['clock']);
  });
});
