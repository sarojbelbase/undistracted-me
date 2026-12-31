import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { useLongPress } from '../../../app/hooks/useLongPress';

const Tile = ({ open, onClick, onPointerDown }) => {
  const press = useLongPress(open);
  return (
    <a
      href="#x"
      onClick={onClick}
      {...press}
      onPointerDown={(e) => { press.onPointerDown(e); onPointerDown?.(e); }}
    >
      tile
    </a>
  );
};

// jsdom's PointerEvent drops the init fields, so they are set by hand.
const pointer = (type, el, props = {}) => {
  const e = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(e, { pointerType: 'touch', pointerId: 1, isPrimary: true, clientX: 10, clientY: 20, ...props });
  act(() => { el.dispatchEvent(e); });
  return e;
};
const wait = (ms) => act(() => { vi.advanceTimersByTime(ms); });

let open;
let click;
let el;
beforeEach(() => {
  vi.useFakeTimers();
  open = vi.fn((e) => e.preventDefault());
  click = vi.fn();
  render(<Tile open={open} onClick={click} />);
  el = screen.getByText('tile');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useLongPress', () => {
  it('opens after 500ms where the finger is', () => {
    pointer('pointerdown', el);
    wait(499);
    expect(open).not.toHaveBeenCalled();
    wait(1);
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0][0]).toMatchObject({ currentTarget: el, clientX: 10, clientY: 20 });
  });

  it('is for a finger only', () => {
    for (const pointerType of ['mouse', 'pen']) pointer('pointerdown', el, { pointerType });
    wait(900);
    expect(open).not.toHaveBeenCalled();
  });

  it('allows 10px of wobble and no more', () => {
    pointer('pointerdown', el);
    pointer('pointermove', el, { clientX: 16, clientY: 28 });
    wait(500);
    expect(open).toHaveBeenCalledTimes(1);

    open.mockClear();
    pointer('pointerup', el);
    pointer('pointerdown', el);
    pointer('pointermove', el, { clientX: 22 });
    wait(500);
    expect(open).not.toHaveBeenCalled();
  });

  it.each(['pointerup', 'pointercancel'])('is called off by %s', (type) => {
    pointer('pointerdown', el);
    wait(200);
    pointer(type, el);
    wait(900);
    expect(open).not.toHaveBeenCalled();
  });

  it('is called off by a scroll', () => {
    pointer('pointerdown', el);
    act(() => { document.dispatchEvent(new Event('scroll')); });
    wait(900);
    expect(open).not.toHaveBeenCalled();
  });

  it('is called off by a second finger', () => {
    pointer('pointerdown', el);
    pointer('pointerdown', el, { pointerId: 2, isPrimary: false });
    wait(900);
    expect(open).not.toHaveBeenCalled();
  });

  it('swallows the click that follows, then lets the next one through', () => {
    pointer('pointerdown', el);
    wait(500);
    pointer('pointerup', el);
    expect(fireEvent.click(el)).toBe(false);
    expect(click).not.toHaveBeenCalled();

    pointer('pointerdown', el);
    pointer('pointerup', el);
    fireEvent.click(el);
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('leaves a tap alone', () => {
    pointer('pointerdown', el);
    wait(100);
    pointer('pointerup', el);
    fireEvent.click(el);
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('does not open twice when the browser sends contextmenu too', () => {
    pointer('pointerdown', el);
    wait(500);
    expect(fireEvent.contextMenu(el)).toBe(false); // no browser menu either
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('opens once when contextmenu comes first, and still swallows the click', () => {
    pointer('pointerdown', el);
    wait(400);
    fireEvent.contextMenu(el);
    wait(400);
    expect(open).toHaveBeenCalledTimes(1);
    pointer('pointerup', el);
    fireEvent.click(el);
    expect(click).not.toHaveBeenCalled();
  });

  it('passes a right click or the menu key on as before, also after a long press', () => {
    pointer('pointerdown', el);
    wait(500);
    pointer('pointerup', el);
    wait(1000);
    fireEvent.contextMenu(el);
    expect(open).toHaveBeenCalledTimes(2);
    fireEvent.click(el);
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('forgets the press when the element goes away', () => {
    pointer('pointerdown', el);
    cleanup();
    wait(900);
    expect(open).not.toHaveBeenCalled();
  });
});

describe('the tap after a long press', () => {
  it('goes through when lifting sent no click', () => {
    pointer('pointerdown', el);
    wait(500);
    pointer('pointerup', el);
    const tap = vi.fn();
    document.body.addEventListener('click', tap);
    pointer('pointerdown', document.body);
    fireEvent.click(document.body);
    expect(tap).toHaveBeenCalledTimes(1);
    document.body.removeEventListener('click', tap);
  });
});
