import { describe, it, expect } from 'vitest';
import { box, loop, makeRandom, rule, strike, swipe, tick } from '../../../app/pen/pen';

/** The corners of a path: [[x, y], ...] in pixels. */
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

const SIZES = [[108, 74], [224, 164], [284, 164], [224, 210], [470, 330], [940, 420]];
const shapes = {
  box: () => box(224, 164, 'clock'),
  loop: () => loop(20, 20, 17, 16, 'today'),
  rule: () => rule(200, 1.5, 'line'),
  strike: () => strike(120, 4, 'done'),
  tick: () => tick(16, 'done'),
  swipe: () => swipe(120, 20, 'next'),
};

describe('the pen', () => {
  it.each(Object.entries(shapes))('draws %s the same way for the same seed, as one closed path', (_, draw) => {
    expect(draw()).toBe(draw());
    expect(draw()).toMatch(/^M-?\d+ -?\d+l[-\d ]+z$/);
  });

  it('draws another line for another seed', () => {
    expect(box(224, 164, 'clock')).not.toBe(box(224, 164, 'clock-2'));
    expect(makeRandom('a')()).not.toBe(makeRandom('b')());
  });

  it.each(SIZES)('keeps the outline of a %i x %i card inside the card and under 3 KB', (w, h) => {
    for (const seed of ['clock', 'tasks', 'notes-8f2', '']) {
      const d = box(w, h, seed);
      expect(d.length).toBeLessThan(3000);
      for (const [x, y] of pointsOf(d)) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(w);
        expect(y).toBeLessThanOrEqual(h);
      }
    }
  });

  it('presses harder in some places than in others', () => {
    const points = pointsOf(box(224, 164, 'clock'));
    const half = points.length / 2;
    const widths = points.slice(4, half - 4).map(([x, y], i) => {
      const back = points.slice(half);
      return Math.min(...back.map(([bx, by]) => Math.hypot(bx - x, by - y)));
    });
    expect(Math.max(...widths) - Math.min(...widths)).toBeGreaterThan(0.4);
  });
});
