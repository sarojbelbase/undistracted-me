import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render } from '@testing-library/react';
import * as pen from '../../../app/pen/pen';

const observers = [];
class FakeResizeObserver {
  constructor(tell) {
    this.tell = tell;
    this.seen = new Set();
    observers.push(this);
  }
  observe(el) { this.seen.add(el); }
  unobserve(el) { this.seen.delete(el); }
}
const resize = (el, width, height) => act(() => observers[0].tell([{ target: el, contentRect: { width, height } }]));

/** The corners of a path in pixels, as [[x, y], ...]. */
const pointsOf = (d) => {
  const [, x, y, rest] = d.match(/^M(-?\d+) (-?\d+)l(.*)z$/);
  const n = rest.match(/-?\d+/g).map(Number);
  const out = [[+x / 10, +y / 10]];
  for (let i = 0; i < n.length; i += 2) {
    const [px, py] = out.at(-1);
    out.push([px + n[i] / 10, py + n[i + 1] / 10]);
  }
  return out;
};

describe('PenOutline', () => {
  let PenOutline;

  beforeEach(async () => {
    observers.length = 0;
    vi.resetModules();
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    vi.doMock('../../../app/pen/pen', () => ({ ...pen, box: vi.fn(pen.box) }));
    ({ PenOutline } = await import('../../../app/pen/PenOutline'));
  });
  afterEach(() => {
    vi.doUnmock('../../../app/pen/pen');
    vi.unstubAllGlobals();
  });

  it('draws again only when the size changes, not on a render', async () => {
    const { box } = await import('../../../app/pen/pen');
    const { container, rerender } = render(<PenOutline seed="clock" />);
    const svg = container.querySelector('svg');
    const path = svg.querySelector('path');
    expect(svg.getAttribute('aria-hidden')).toBe('true');

    resize(svg, 224.3, 164);
    const first = path.getAttribute('d');
    expect(first).toBe(pen.box(224, 164, 'clock', { width: 2.5, inset: 0.3 }));

    rerender(<PenOutline seed="clock" />);
    resize(svg, 224.1, 164);
    expect(box).toHaveBeenCalledTimes(1);
    expect(path.getAttribute('d')).toBe(first);

    resize(svg, 470, 164);
    expect(box).toHaveBeenCalledTimes(2);
    expect(path.getAttribute('d')).not.toBe(first);
  });

  it('draws the card line with the thicker nib, at the very edge of the card', () => {
    const { container } = render(<PenOutline seed="clock" />);
    const svg = container.querySelector('svg');
    const path = svg.querySelector('path');
    for (const [w, h] of [[200, 120], [940, 420]]) {
      resize(svg, w, h);
      const d = path.getAttribute('d');
      expect(d).toBe(pen.box(w, h, 'clock', { width: 2.5, inset: 0.3 }));
      const points = pointsOf(d);
      // Its wander may cost a hair of the line, never more.
      for (const [x, y] of points) {
        expect(x).toBeGreaterThanOrEqual(-0.6);
        expect(y).toBeGreaterThanOrEqual(-0.6);
        expect(x).toBeLessThanOrEqual(w + 0.6);
        expect(y).toBeLessThanOrEqual(h + 0.6);
      }
      // No pale rim outside of it.
      expect(Math.min(...points.map(([x]) => x))).toBeLessThan(0.6);
    }
  });

  it('shares one observer between all cards and lets go of a card that is gone', () => {
    const { container, unmount } = render(<><PenOutline seed="a" /><PenOutline seed="b" /></>);
    expect(observers).toHaveLength(1);
    expect(observers[0].seen.size).toBe(2);
    expect(container.querySelectorAll('path')).toHaveLength(2);
    unmount();
    expect(observers[0].seen.size).toBe(0);
  });
});
