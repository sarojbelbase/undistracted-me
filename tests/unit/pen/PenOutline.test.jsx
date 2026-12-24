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
    expect(first).toBe(pen.box(224, 164, 'clock'));

    rerender(<PenOutline seed="clock" />);
    resize(svg, 224.1, 164);
    expect(box).toHaveBeenCalledTimes(1);
    expect(path.getAttribute('d')).toBe(first);

    resize(svg, 470, 164);
    expect(box).toHaveBeenCalledTimes(2);
    expect(path.getAttribute('d')).not.toBe(first);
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
