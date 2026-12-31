import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BaseWidget } from '../../../app/widgets/BaseWidget';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); });

const card = (props = {}) => render(
  <div className={props.arranging ? 'widget-arranging' : ''}>
    <BaseWidget onRemove={() => {}}>
      <p>face</p>
      <input aria-label="field" />
      <a href="#x" data-hold="">site</a>
    </BaseWidget>
  </div>,
);
// jsdom's PointerEvent drops the init fields, so they are set by hand.
const down = (el, pointerType = 'touch') => {
  const e = new Event('pointerdown', { bubbles: true, cancelable: true });
  Object.assign(e, { pointerType, isPrimary: true, clientX: 5, clientY: 5 });
  act(() => { el.dispatchEvent(e); });
};
const wait = () => act(() => { vi.advanceTimersByTime(600); });
const menu = () => screen.queryByRole('menu');

describe('holding a card', () => {
  it('opens its options', () => {
    card();
    down(screen.getByText('face'));
    wait();
    expect(menu()).not.toBeNull();
  });

  it.each(['field', 'site'])('leaves the hold to the %s', (name) => {
    card();
    down(name === 'field' ? screen.getByLabelText('field') : screen.getByText('site'));
    wait();
    expect(menu()).toBeNull();
  });

  it('is a drag while arranging, not the options', () => {
    card({ arranging: true });
    down(screen.getByText('face'));
    wait();
    expect(menu()).toBeNull();
  });

  it('leaves a mouse its right click', () => {
    card();
    down(screen.getByText('face'), 'mouse');
    const native = fireEvent.contextMenu(screen.getByText('face'));
    expect(native).toBe(true);
    expect(menu()).toBeNull();
  });
});
