/**
 * A fresh board (or "Reset layout") is packed into a tidy first view; saved
 * positions are left exactly where they are.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';

const grid = vi.hoisted(() => ({ layouts: null }));

vi.mock('react-grid-layout', () => ({
  Responsive: ({ layouts }) => {
    grid.layouts = layouts;
    return null;
  },
  useContainerWidth: () => ({ width: 1440, containerRef: { current: null }, mounted: true }),
}));

import { WidgetGrid } from '../../../app/widgets/WidgetGrid';
import { defaultWidgetInstances } from '../../../app/store/seedWidgetInstances';
import { STORAGE_KEYS } from '../../../app/constants/storageKeys';

beforeEach(() => {
  localStorage.clear();
  grid.layouts = null;
  vi.stubGlobal('innerWidth', 1440);
  vi.stubGlobal('innerHeight', 900);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('WidgetGrid first layout', () => {
  it('packs the default cards into one row on a desktop', () => {
    render(<WidgetGrid instances={defaultWidgetInstances()} onRemoveInstance={() => {}} />);

    const { lg } = grid.layouts;
    expect(lg).toHaveLength(defaultWidgetInstances().length);
    expect(lg.map((l) => l.y)).toEqual(lg.map(() => 0));
  });

  it('leaves saved positions alone', () => {
    const instances = defaultWidgetInstances();
    const saved = instances.map(({ id }, n) => ({ i: id, x: 0, y: n * 20, w: 8, h: 8 }));
    localStorage.setItem(STORAGE_KEYS.WIDGET_LAYOUT, JSON.stringify({ lg: saved }));

    render(<WidgetGrid instances={instances} onRemoveInstance={() => {}} />);

    expect(grid.layouts.lg.map((l) => [l.i, l.x, l.y])).toEqual(saved.map((l) => [l.i, l.x, l.y]));
  });
});
