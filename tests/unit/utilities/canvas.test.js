/**
 * Tests for app/utilities/canvas.js
 *
 * Strategy: the whole point of these helpers is to make a future canvas sharp
 * at fractional display scales. A wrong DPR read, a stacked transform, or a
 * fractional ratio left unrounded would silently produce a blurry or misdrawn
 * canvas, so the tests pin each of those invariants.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { getDevicePixelRatio, setupHiDpiCanvas } from '../../../app/utilities/canvas';

/**
 * A minimal stand-in for a real <canvas> (jsdom has no 2D context). Tracks
 * width/height assignments so we can assert the "only resize when needed"
 * behavior: a real canvas clears its pixels on every width/height assignment.
 */
const makeCanvas = () => {
  const state = { width: 300, height: 150, sets: [] };
  const ctx = { setTransform: vi.fn() };
  const getContext = vi.fn(() => ctx);
  const canvas = new Proxy({}, {
    get(_t, prop) {
      if (prop === 'width') return state.width;
      if (prop === 'height') return state.height;
      if (prop === 'getContext') return getContext;
      return undefined;
    },
    set(_t, prop, value) {
      if (prop === 'width' || prop === 'height') {
        state.sets.push([prop, value]);
        state[prop] = value;
      }
      return true;
    },
  });
  return { canvas, state, ctx };
};

describe('getDevicePixelRatio', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns 1 when devicePixelRatio is unavailable', () => {
    vi.stubGlobal('devicePixelRatio', undefined);
    expect(getDevicePixelRatio()).toBe(1);
  });

  it('returns 1 when devicePixelRatio is zero or negative', () => {
    vi.stubGlobal('devicePixelRatio', 0);
    expect(getDevicePixelRatio()).toBe(1);
    vi.stubGlobal('devicePixelRatio', -1);
    expect(getDevicePixelRatio()).toBe(1);
  });

  it('returns the value when set', () => {
    vi.stubGlobal('devicePixelRatio', 1.5);
    expect(getDevicePixelRatio()).toBe(1.5);
  });
});

describe('setupHiDpiCanvas', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sizes the backing store to cssSize × dpr', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    const { canvas } = makeCanvas();
    const { width, height } = setupHiDpiCanvas(canvas, 100, 50);

    expect(canvas.width).toBe(200);
    expect(canvas.height).toBe(100);
    expect(width).toBe(200);
    expect(height).toBe(100);
  });

  it('scales the context so drawing uses CSS coordinates', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    const { canvas, ctx } = makeCanvas();
    const res = setupHiDpiCanvas(canvas, 100, 50);

    expect(ctx.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);
    expect(res.dpr).toBe(2);
    expect(res.ctx).toBe(ctx);
  });

  it('rounds fractional ratios instead of truncating', () => {
    vi.stubGlobal('devicePixelRatio', 1.25);
    const { canvas } = makeCanvas();
    setupHiDpiCanvas(canvas, 101, 7);

    expect(canvas.width).toBe(126); // 101 * 1.25 = 126.25
    expect(canvas.height).toBe(9); // 7 * 1.25 = 8.75
  });

  it('never assigns a zero or negative backing size', () => {
    vi.stubGlobal('devicePixelRatio', 1);
    const { canvas } = makeCanvas();
    setupHiDpiCanvas(canvas, 0, -5);

    expect(canvas.width).toBe(1);
    expect(canvas.height).toBe(1);
  });

  it('does not reassign width/height when the size is unchanged', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    const { canvas, state } = makeCanvas();

    setupHiDpiCanvas(canvas, 100, 50);
    state.sets = [];
    setupHiDpiCanvas(canvas, 100, 50);

    expect(state.sets).toEqual([]);
  });

  it('uses an absolute transform so repeated setups never stack the ratio', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    const { canvas, ctx } = makeCanvas();

    setupHiDpiCanvas(canvas, 100, 50);
    setupHiDpiCanvas(canvas, 100, 50);

    expect(ctx.setTransform).toHaveBeenCalledTimes(2);
    expect(ctx.setTransform).toHaveBeenLastCalledWith(2, 0, 0, 2, 0, 0);
  });
});
