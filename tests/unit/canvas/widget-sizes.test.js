/**
 * Every registered widget declares `size: { default, allowed }` in whole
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
import { isValidSizeSpec, BP_COLS } from '../../../app/widgets/sizeScale.js';

const BPS = Object.keys(BP_COLS);

// Default grid sizes and lg positions from before cell-based sizing (the
// signature sizes). They must never change.
const SIGNATURE = {"clock": {"xy": [0, 0], "lg": [8, 8], "md": [8, 8], "sm": [8, 10], "xs": [8, 11], "xxs": [8, 14]}, "dateToday": {"xy": [18, 0], "lg": [8, 8], "md": [8, 8], "sm": [8, 10], "xs": [8, 11], "xxs": [8, 14]}, "progress": {"xy": [33, 0], "lg": [8, 8], "md": [8, 8], "sm": [8, 10], "xs": [8, 11], "xxs": [8, 14]}, "countdown": {"xy": [41, 0], "lg": [7, 8], "md": [8, 8], "sm": [8, 10], "xs": [8, 11], "xxs": [8, 14]}, "events": {"xy": [34, 8], "lg": [14, 10], "md": [16, 10], "sm": [12, 12], "xs": [16, 14], "xxs": [8, 18]}, "calendar": {"xy": [8, 0], "lg": [10, 8], "md": [12, 8], "sm": [12, 10], "xs": [20, 12], "xxs": [8, 12]}, "weather": {"xy": [24, 20], "lg": [8, 8], "md": [8, 8], "sm": [8, 10], "xs": [8, 11], "xxs": [8, 14]}, "pomodoro": {"xy": [16, 18], "lg": [8, 10], "md": [8, 10], "sm": [8, 12], "xs": [8, 14], "xxs": [8, 18]}, "notes": {"xy": [0, 18], "lg": [8, 10], "md": [12, 10], "sm": [12, 12], "xs": [16, 14], "xxs": [8, 18]}, "bookmark": {"xy": [37, 18], "lg": [3, 4], "md": [4, 4], "sm": [4, 6], "xs": [8, 11], "xxs": [8, 14]}, "quickAccess": {"xy": [24, 16], "lg": [10, 4], "md": [8, 4], "sm": [16, 5], "xs": [16, 6], "xxs": [8, 8]}, "media": {"xy": [8, 8], "lg": [8, 10], "md": [12, 10], "sm": [8, 12], "xs": [8, 14], "xxs": [8, 18]}, "stock": {"xy": [26, 0], "lg": [7, 8], "md": [12, 8], "sm": [8, 10], "xs": [8, 14], "xxs": [8, 18]}, "occasions": {"xy": [16, 8], "lg": [8, 10], "md": [16, 10], "sm": [12, 12], "xs": [8, 14], "xxs": [8, 18]}, "dailys": {"xy": [24, 8], "lg": [10, 8], "md": [10, 8], "sm": [12, 10], "xs": [8, 12], "xxs": [8, 14]}, "rss": {"xy": [0, 8], "lg": [8, 10], "md": [12, 12], "sm": [12, 14], "xs": [8, 16], "xxs": [8, 16]}, "expense": {"xy": [8, 18], "lg": [8, 10], "md": [8, 9], "sm": [8, 12], "xs": [8, 14], "xxs": [8, 15]}, "pocket": {"xy": [40, 18], "lg": [8, 10], "md": [12, 12], "sm": [12, 14], "xs": [8, 16], "xxs": [8, 16]}, "tasks": {"xy": [8, 28], "lg": [8, 10], "md": [12, 12], "sm": [12, 14], "xs": [8, 16], "xxs": [8, 16]}, "watcher": {"xy": [0, 28], "lg": [8, 10], "md": [12, 12], "sm": [12, 14], "xs": [8, 16], "xxs": [8, 16]}, "subscriptions": {"xy": [16, 8], "lg": [8, 10], "md": [16, 10], "sm": [12, 12], "xs": [8, 14], "xxs": [8, 18]}};

describe.each(WIDGET_REGISTRY.map((w) => [w.type, w]))('%s size', (_type, reg) => {
  it('declares a valid size spec', () => {
    expect(isValidSizeSpec(reg.size)).toBe(true);
  });

  it('can shrink to 1x1 and offers a handful of sizes', () => {
    expect(reg.size.allowed).toContainEqual([1, 1]);
    expect(reg.size.allowed.length).toBeGreaterThanOrEqual(3);
  });

  it('never allows a size bigger than 3 columns wide or 3 rows tall', () => {
    for (const [c, r] of reg.size.allowed) {
      expect(c).toBeLessThanOrEqual(3);
      expect(r).toBeLessThanOrEqual(3);
    }
  });

  it('never grows a 1x1 default past 2x2', () => {
    // a 1x1 default (Bookmark) may never grow past 2x2
    if (reg.size.default[0] * reg.size.default[1] === 1) {
      for (const [c, r] of reg.size.allowed) expect(c * r).toBeLessThanOrEqual(4);
    }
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
