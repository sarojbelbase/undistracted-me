import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { holdToDrag } from '../../../app/widgets/touchDrag.js';

let root, scroller, card, grip, onHold, stop, grid;

const touch = (identifier, x = 10, y = 10) => ({ identifier, clientX: x, clientY: y });
const fire = (type, target, changed, touches = changed) => {
  const e = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(e, {
    changedTouches: { value: changed }, touches: { value: touches }, targetTouches: { value: touches },
  });
  target.dispatchEvent(e);
  return e;
};

beforeEach(() => {
  vi.useFakeTimers();
  root = document.createElement('div');
  scroller = document.createElement('div');
  card = document.createElement('div');
  card.className = 'react-grid-item';
  grip = document.createElement('span');
  grip.className = 'um-resize-handle';
  card.append(grip);
  root.append(card);
  scroller.append(root);
  document.body.append(scroller);
  onHold = vi.fn();
  grid = vi.fn();
  card.addEventListener('touchstart', grid);
  card.addEventListener('touchmove', grid);
  stop = holdToDrag(root, scroller, onHold);
});

afterEach(() => {
  stop();
  scroller.remove();
  vi.useRealTimers();
});

describe('holdToDrag', () => {
  it('gives the touch to the grid after a hold', () => {
    fire('touchstart', card, [touch(1)]);
    expect(grid).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(onHold).toHaveBeenCalledWith(card);
    expect(grid).toHaveBeenCalledTimes(1);
    expect(grid.mock.calls[0][0].changedTouches[0].identifier).toBe(1);
    expect(fire('touchmove', card, [touch(1, 10, 60)]).defaultPrevented).toBe(true);
    fire('touchend', card, [touch(1)], []);
    expect(onHold).toHaveBeenLastCalledWith(null);
  });

  it('leaves a quick move to the browser', () => {
    fire('touchstart', card, [touch(1)]);
    const move = fire('touchmove', card, [touch(1, 10, 40)]);
    vi.advanceTimersByTime(500);
    expect(move.defaultPrevented).toBe(false);
    expect(onHold).not.toHaveBeenCalled();
  });

  it('passes a grip straight to the grid', () => {
    fire('touchstart', grip, [touch(1)]);
    expect(grid).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(500);
    expect(onHold).not.toHaveBeenCalled();
  });

  it('picks nothing up when a second finger lands first', () => {
    fire('touchstart', card, [touch(1)]);
    fire('touchstart', card, [touch(2)], [touch(1), touch(2)]);
    vi.advanceTimersByTime(500);
    expect(onHold).not.toHaveBeenCalled();
  });

  it('keeps the card through a second finger', () => {
    fire('touchstart', card, [touch(1)]);
    vi.advanceTimersByTime(200);
    grid.mockClear();
    fire('touchstart', card, [touch(2)], [touch(1), touch(2)]);
    fire('touchend', card, [touch(2)], [touch(1)]);
    expect(grid).not.toHaveBeenCalled();
    expect(onHold).toHaveBeenCalledTimes(1);
  });

  it('lets a card go when its finger vanished without an end', () => {
    fire('touchstart', card, [touch(1)]);
    vi.advanceTimersByTime(200);
    fire('touchstart', card, [touch(2)]);
    expect(onHold).toHaveBeenLastCalledWith(null);
    vi.advanceTimersByTime(200);
    expect(onHold).toHaveBeenLastCalledWith(card);
  });

  it('lets go on touchcancel', () => {
    fire('touchstart', card, [touch(1)]);
    vi.advanceTimersByTime(200);
    fire('touchcancel', card, [touch(1)], []);
    expect(onHold).toHaveBeenLastCalledWith(null);
  });

  it('tells the grid where the finger is when the page scrolls', () => {
    fire('touchstart', card, [touch(1)]);
    vi.advanceTimersByTime(200);
    grid.mockClear();
    scroller.dispatchEvent(new Event('scroll'));
    expect(grid).toHaveBeenCalledTimes(1);
    expect(grid.mock.calls[0][0].type).toBe('touchmove');
  });

  it('stops listening', () => {
    fire('touchstart', card, [touch(1)]);
    vi.advanceTimersByTime(200);
    stop();
    expect(onHold).toHaveBeenLastCalledWith(null);
    onHold.mockClear();
    fire('touchstart', card, [touch(2)]);
    vi.advanceTimersByTime(500);
    expect(onHold).not.toHaveBeenCalled();
  });
});
