import { describe, it, expect } from 'vitest';
import { createStackCompactor, createFreeCompactor, hasOverlap } from '../../../app/widgets/freeLayout.js';

const COLS = 8;
const card = (i, y, extra = {}) => ({ i, x: 0, y, w: 8, h: 4, ...extra });
const column = [card('a', 0), card('b', 4), card('c', 8)];
const order = (layout) => [...layout].sort((a, b) => a.y - b.y || a.x - b.x).map((l) => l.i).join('');
const drop = (layout, i, at) => createStackCompactor().compact(
  layout.map((l) => (l.i === i ? { ...l, ...at, moved: true } : l)), COLS,
);

describe('createStackCompactor', () => {
  it('puts the card in hand first', () => {
    const out = drop(column, 'c', { y: 0 });
    expect(order(out)).toBe('cab');
    expect(hasOverlap(out)).toBe(false);
  });

  it('puts it between two others', () => {
    const out = drop(column, 'c', { y: 3 });
    expect(order(out)).toBe('acb');
    expect(out.find((l) => l.i === 'b').y).toBe(8);
  });

  it('puts it last and closes the gap it left', () => {
    const out = drop(column, 'a', { y: 30 });
    expect(order(out)).toBe('bca');
    expect(out.map((l) => l.y).sort((x, y) => x - y)).toEqual([0, 4, 8]);
  });

  it('keeps the order given and leaves nothing marked as moved', () => {
    const out = drop(column, 'b', { y: 0 });
    expect(out.map((l) => l.i)).toEqual(['a', 'b', 'c']);
    expect(out.every((l) => !l.moved)).toBe(true);
  });

  it('goes between two half-width cards in a row', () => {
    const row = [card('a', 0, { w: 4 }), card('b', 0, { x: 4, w: 4 }), card('c', 4, { w: 4 })];
    expect(order(drop(row, 'c', { x: 3, y: 0 }))).toBe('acb');
    expect(order(drop(row, 'c', { x: 0, y: 0 }))).toBe('cab');
  });

  it('with no card in hand does what the free one does', () => {
    const gappy = [card('a', 0), card('b', 2), card('c', 20)];
    expect(createStackCompactor().compact(gappy, COLS)).toEqual(createFreeCompactor().compact(gappy, COLS));
  });

  it('leaves a card moved by a resize grip to the free rules', () => {
    const gappy = [card('a', 0), card('b', 18, { h: 6, moved: true })];
    const out = createStackCompactor({ isResizing: () => true }).compact(gappy, COLS);
    expect(out.find((l) => l.i === 'b').y).toBe(18);
  });
});
