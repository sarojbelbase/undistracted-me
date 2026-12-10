/**
 * Every registered widget declares `size: { default, min, max }` in whole
 * cells, and the registry derives grid-unit geometry from it:
 *   - reg.w/h and reg.breakpoints[bp].w/h come from size.default via sizeScale
 *   - reg.limits[bp] carries react-grid-layout min/max for the resize handles
 *   - nothing is wider than its breakpoint, and every widget can reach 1x1
 */
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../../app/store/useWidgetInstancesStore', () => ({
  useWidgetInstancesStore: vi.fn((selector) =>
    typeof selector === 'function' ? selector({ instances: [], widgetSettings: {} }) : undefined,
  ),
}));

import { WIDGET_REGISTRY } from '../../../app/widgets/index.js';
import { cellsToGrid, isValidSizeSpec, BP_COLS } from '../../../app/widgets/sizeScale.js';

const BPS = Object.keys(BP_COLS);

describe.each(WIDGET_REGISTRY.map((w) => [w.type, w]))('%s size', (_type, reg) => {
  it('declares a valid size spec', () => {
    expect(isValidSizeSpec(reg.size)).toBe(true);
  });

  it('can shrink to 1x1 and grow to at least 3x3 or its stated max', () => {
    expect(reg.size.min).toEqual([1, 1]);
    expect(reg.size.max[0] * reg.size.max[1]).toBeGreaterThanOrEqual(9);
  });

  it('derives lg w/h from the default size', () => {
    const { w, h } = cellsToGrid('lg', reg.size.default);
    expect({ w: reg.w, h: reg.h }).toEqual({ w, h });
  });

  it.each(BPS)('has sane geometry and limits at %s', (bp) => {
    const geo = bp === 'lg' ? reg : reg.breakpoints[bp];
    expect(geo.w).toBeGreaterThan(0);
    expect(geo.h).toBeGreaterThan(0);
    expect(geo.x + geo.w).toBeLessThanOrEqual(BP_COLS[bp]);
    const lim = reg.limits[bp];
    expect(lim.minW).toBeLessThanOrEqual(geo.w);
    expect(geo.w).toBeLessThanOrEqual(lim.maxW);
    expect(lim.minH).toBeLessThanOrEqual(geo.h);
    expect(geo.h).toBeLessThanOrEqual(lim.maxH);
    expect(lim.maxW).toBeLessThanOrEqual(BP_COLS[bp]);
  });
});
