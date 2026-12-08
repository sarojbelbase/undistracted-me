/**
 * End-to-end check of the free compactor against the REAL react-grid-layout
 * <Responsive> component (mount path, not just our pure function):
 *   - overlapping layouts handed to the grid render collision-free
 *   - a floating widget is NOT pulled up (no gravity)
 *   - a widget with y: Infinity lands on screen, not on top of another
 *   - onLayoutChange reports the resolved layout
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { Responsive } from 'react-grid-layout';
import { createFreeCompactor, resolveFreeLayout, hasOverlap } from '../../../app/widgets/freeLayout.js';

const COLS = { lg: 48, md: 40, sm: 24, xs: 16, xxs: 8 };
const BREAKPOINTS = { lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 };

function mountGrid(layouts, children, extra = {}) {
  const onLayoutChange = vi.fn();
  const compactor = createFreeCompactor({ maxRows: 36 });
  const utils = render(
    <Responsive
      width={1440}
      breakpoints={BREAKPOINTS}
      cols={COLS}
      rowHeight={8.5}
      margin={[14, 14]}
      layouts={layouts}
      compactor={compactor}
      onLayoutChange={onLayoutChange}
      {...extra}
    >
      {Object.values(layouts)[0].map((l) => (
        <div key={l.i} data-id={l.i} />
      ))}
    </Responsive>,
  );
  return { ...utils, onLayoutChange };
}

const lastLayout = (fn) => fn.mock.calls.at(-1)?.[0] ?? [];

// Rendered position of a grid item, in px, read from the DOM the way a user sees it.
const pos = (container, id) => {
  const item = container.querySelector(`[data-id="${id}"]`).closest('.react-grid-item');
  const t = item.style.transform || '';
  const m = /translate\(\s*(-?[\d.]+)px,\s*(-?[\d.]+)px/.exec(t);
  return m
    ? { x: Number(m[1]), y: Number(m[2]) }
    : { x: parseFloat(item.style.left), y: parseFloat(item.style.top) };
};
const ROW_PITCH = 8.5 + 14;

describe('free compactor inside <Responsive>', () => {
  it('renders overlapping input collision-free', () => {
    const lg = [
      { i: 'a', x: 0, y: 0, w: 10, h: 10 },
      { i: 'b', x: 4, y: 2, w: 10, h: 10 },
      { i: 'c', x: 8, y: 4, w: 10, h: 10 },
    ];
    const { onLayoutChange } = mountGrid({ lg }, null);
    const out = lastLayout(onLayoutChange);
    expect(out).toHaveLength(3);
    expect(hasOverlap(out)).toBe(false);
  });

  it('does not apply gravity: a floating widget renders where it was put', () => {
    const top = mountGrid({ lg: [{ i: 'solo', x: 6, y: 0, w: 8, h: 8 }] }, null);
    const y0 = pos(top.container, 'solo').y;
    top.unmount();
    const low = mountGrid({ lg: [{ i: 'solo', x: 6, y: 20, w: 8, h: 8 }] }, null);
    expect(pos(low.container, 'solo').y - y0).toBeCloseTo(20 * ROW_PITCH, 0);
  });

  // RGL normalises `y: Infinity` to "bottom of the layout" BEFORE any compactor
  // runs, so the auto-slot rule only works because WidgetGrid resolves the
  // layout first (its layoutItems memo). This test mirrors that data path.
  it('data path + compactor: a new widget lands beside, not below', () => {
    const raw = [
      { i: 'a', x: 0, y: 0, w: 10, h: 10 },
      { i: 'new', x: 0, y: Infinity, w: 10, h: 10 },
    ];
    const lg = resolveFreeLayout(raw, 48, { maxRows: 36 });
    expect(lg.find((l) => l.i === 'new')).toMatchObject({ x: 10, y: 0 });
    const { onLayoutChange, container } = mountGrid({ lg }, null);
    const out = lastLayout(onLayoutChange);
    if (out.length) expect(hasOverlap(out)).toBe(false);
    expect(pos(container, 'new').y).toBe(pos(container, 'a').y);
  });
});
