import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useSwipeToNavigate } from '../../../app/hooks/useSwipeToNavigate';

afterEach(cleanup);

const next = vi.fn();
const capture = vi.fn();
const Card = () => {
  const { handlers } = useSwipeToNavigate({ onNext: next, onPrev: () => {} });
  return (
    <article {...handlers}>
      <button type="button" data-swipe="">headline</button>
    </article>
  );
};
const pointer = (type, el, clientX) => {
  const e = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(e, { pointerType: 'touch', pointerId: 1, button: 0, clientX });
  act(() => { el.dispatchEvent(e); });
};
const setup = () => {
  next.mockClear();
  capture.mockClear();
  render(<Card />);
  screen.getByRole('article').setPointerCapture = capture;
  return screen.getByRole('button');
};

describe('a swipe that starts on the headline', () => {
  it('turns the page', () => {
    const headline = setup();
    pointer('pointerdown', headline, 200);
    pointer('pointermove', headline, 100);
    pointer('pointerup', headline, 100);
    expect(next).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalled();
  });

  it('leaves a tap to the headline', () => {
    const headline = setup();
    pointer('pointerdown', headline, 200);
    pointer('pointerup', headline, 201);
    expect(next).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalled();
  });
});
