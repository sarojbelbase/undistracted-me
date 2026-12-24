import { describe, expect, it } from 'vitest';
import { isArrowKey, moveByKey, resizeByKey } from '../../../app/widgets/arrangeKeys';
import { overlaps } from '../../../app/widgets/freeLayout';

const spec = { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2]] };
const at = (layout, id = 'a') => { const { x, y, w, h } = layout.find((l) => l.i === id); return [x, y, w, h]; };
const move = (layout, key) => moveByKey(layout, 'a', key, { bp: 'lg', maxRows: 40 });
const resize = (layout, key) => resizeByKey(layout, 'a', key, { bp: 'lg', spec });

describe('moving with the arrow keys', () => {
  const alone = [{ i: 'a', x: 4, y: 5, w: 8, h: 10 }];

  it('goes one cell in that direction', () => {
    expect(at(move(alone, 'ArrowRight'))).toEqual([8, 5, 8, 10]);
    expect(at(move(alone, 'ArrowLeft'))).toEqual([0, 5, 8, 10]);
    expect(at(move(alone, 'ArrowUp'))).toEqual([4, 0, 8, 10]);
    expect(at(move(alone, 'ArrowDown'))).toEqual([4, 10, 8, 10]);
  });

  it('jumps over a card in the way and leaves that card alone', () => {
    const next = move([...alone, { i: 'b', x: 12, y: 5, w: 4, h: 5 }], 'ArrowRight');
    expect(at(next)).toEqual([16, 5, 8, 10]);
    expect(at(next, 'b')).toEqual([12, 5, 4, 5]);
  });

  it('gives the same layout back at the end of the page', () => {
    const corner = [{ i: 'a', x: 0, y: 0, w: 8, h: 10 }];
    expect(move(corner, 'ArrowLeft')).toBe(corner);
    expect(move(corner, 'ArrowUp')).toBe(corner);
    const wall = [{ i: 'a', x: 36, y: 0, w: 8, h: 10 }, { i: 'b', x: 44, y: 0, w: 4, h: 5 }];
    expect(move(wall, 'ArrowRight')).toBe(wall);
  });
});

describe('resizing with Shift and the arrow keys', () => {
  it('takes the next size the widget allows, on that side', () => {
    const small = [{ i: 'a', x: 0, y: 0, w: 4, h: 5 }];
    const wide = resize(small, 'ArrowRight');
    expect(at(wide)).toEqual([0, 0, 8, 5]);
    const big = resize(wide, 'ArrowDown');
    expect(at(big)).toEqual([0, 0, 8, 10]);
    expect(resize(big, 'ArrowDown')).toBe(big);
    expect(at(resize(big, 'ArrowUp'))).toEqual([0, 0, 8, 5]);
    expect(at(resize(big, 'ArrowLeft'))).toEqual([0, 0, 4, 5]);
    expect(resize(small, 'ArrowLeft')).toBe(small);
  });

  it('stays on the page and keeps its place: the neighbours move', () => {
    const next = resize([{ i: 'a', x: 40, y: 0, w: 4, h: 5 }, { i: 'b', x: 44, y: 0, w: 4, h: 5 }], 'ArrowRight');
    expect(at(next)).toEqual([40, 0, 8, 5]);
    expect(overlaps(next[0], next[1])).toBe(false);
    expect(next[0].static).toBeUndefined();
    expect(at(resize([{ i: 'a', x: 44, y: 0, w: 4, h: 5 }], 'ArrowRight'))).toEqual([40, 0, 8, 5]);
  });
});

it('knows its keys', () => {
  expect(['ArrowUp', 'Enter', 'a'].map(isArrowKey)).toEqual([true, false, false]);
});
