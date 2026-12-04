/**
 * Tests for app/components/ui/SortableList.jsx (S-5).
 *
 * Pointer drag is driven with synthetic pointer events. This jsdom ships a
 * working PointerEvent constructor, so fireEvent.pointerDown carries clientY,
 * button and pointerId through to the component. setPointerCapture is absent in
 * jsdom and is mocked in beforeAll; getBoundingClientRect is mocked to return
 * deterministic stacked rows (40px tall, y = index * 40) so the drag math is
 * deterministic. Keyboard reorder goes through the handle's keydown handler.
 *
 * The settle timeout (170ms) is advanced with vi.useFakeTimers plus act, which
 * also keeps the onReorder call inside React's act boundary.
 */
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { SortableList } from '../../../app/components/ui/SortableList';

afterEach(cleanup);

const ROW_H = 40;

beforeAll(() => {
  if (typeof HTMLElement.prototype.setPointerCapture !== 'function') {
    HTMLElement.prototype.setPointerCapture = vi.fn();
  }
  if (typeof HTMLElement.prototype.releasePointerCapture !== 'function') {
    HTMLElement.prototype.releasePointerCapture = vi.fn();
  }
});

let rectSpy;
beforeAll(() => {
  rectSpy = vi
    .spyOn(Element.prototype, 'getBoundingClientRect')
    .mockImplementation(function () {
      const siblings = this.parentElement ? Array.from(this.parentElement.children) : [];
      const index = siblings.indexOf(this);
      const top = index * ROW_H;
      return {
        top,
        bottom: top + ROW_H,
        height: ROW_H,
        left: 0,
        right: 200,
        width: 200,
        x: 0,
        y: top,
        toJSON: () => ({}),
      };
    });
});

afterAll(() => {
  rectSpy.mockRestore();
});

const renderList = (props = {}) => {
  const onReorder = vi.fn();
  const view = render(
    <SortableList
      ids={['a', 'b', 'c']}
      onReorder={onReorder}
      labelFor={(id) => id}
      renderItem={(id, { handle }) => (
        <div>
          {handle}
          <span>{id}</span>
        </div>
      )}
      {...props}
    />,
  );
  return { onReorder, ...view };
};

const handleFor = (label) => screen.getByRole('button', { name: label });
const status = () => screen.getByRole('status');

// Controlled wrapper so the ids actually move on reorder and announcements
// read the post-move positions.
const Controlled = ({ initial, onChange }) => {
  const [ids, setIds] = useState(initial);
  return (
    <SortableList
      ids={ids}
      onReorder={(next) => {
        setIds(next);
        onChange?.(next);
      }}
      labelFor={(id) => id}
      renderItem={(id, { handle }) => (
        <div>
          {handle}
          <span>{id}</span>
        </div>
      )}
    />
  );
};

describe('SortableList', () => {
  it('renders a panel with one handle per row labelled by position', () => {
    const { container } = renderList();

    expect(container.querySelector('.um-sort')).toBeInTheDocument();
    expect(container.querySelectorAll('.um-sort__item')).toHaveLength(3);

    const handleA = handleFor('Reorder a. Position 1 of 3');
    expect(handleA).toHaveAttribute('aria-pressed', 'false');
    expect(handleFor('Reorder b. Position 2 of 3')).toBeInTheDocument();
    expect(handleFor('Reorder c. Position 3 of 3')).toBeInTheDocument();
  });

  it('spreads itemAttrs onto each row', () => {
    const { container } = renderList({
      itemAttrs: (id, i) => ({ 'data-more': i >= 2 ? '' : undefined, 'data-i': i }),
    });

    const items = container.querySelectorAll('.um-sort__item');
    expect(items[2]).toHaveAttribute('data-more');
    expect(items[0]).toHaveAttribute('data-i', '0');
    expect(items[1]).toHaveAttribute('data-i', '1');
  });

  it('marks the flashing row with a data attribute and the flash class', () => {
    const { container } = renderList({ flashId: 'b' });

    const items = container.querySelectorAll('.um-sort__item');
    expect(items[1]).toHaveAttribute('data-flash');
    expect(items[1]).toHaveClass('um-sort__item--flash');
    expect(items[0]).not.toHaveAttribute('data-flash');
    expect(items[2]).not.toHaveClass('um-sort__item--flash');
  });

  describe('keyboard reorder', () => {
    it('grabs, moves, drops and announces the move', () => {
      const onChange = vi.fn();
      render(<Controlled initial={['a', 'b', 'c']} onChange={onChange} />);

      const handleA = handleFor('Reorder a. Position 1 of 3');

      fireEvent.keyDown(handleA, { key: ' ' });
      expect(handleA).toHaveAttribute('aria-pressed', 'true');
      expect(status()).toHaveTextContent('a grabbed at position 1 of 3');

      fireEvent.keyDown(handleA, { key: 'ArrowDown' });
      expect(onChange).toHaveBeenLastCalledWith(['b', 'a', 'c']);
      expect(status()).toHaveTextContent('a at position 2 of 3');

      fireEvent.keyDown(handleA, { key: ' ' });
      expect(handleA).toHaveAttribute('aria-pressed', 'false');
      expect(status()).toHaveTextContent('a dropped at position 2 of 3');
    });

    it('moves with Arrow Up and commits the order', () => {
      const onChange = vi.fn();
      render(<Controlled initial={['a', 'b', 'c']} onChange={onChange} />);

      const handleC = handleFor('Reorder c. Position 3 of 3');

      fireEvent.keyDown(handleC, { key: 'Enter' });
      fireEvent.keyDown(handleC, { key: 'ArrowUp' });

      expect(onChange).toHaveBeenLastCalledWith(['a', 'c', 'b']);
      expect(status()).toHaveTextContent('c at position 2 of 3');
    });

    it('Escape restores the original order without leaving a grab', () => {
      const onChange = vi.fn();
      render(<Controlled initial={['a', 'b', 'c']} onChange={onChange} />);

      const handleA = handleFor('Reorder a. Position 1 of 3');

      fireEvent.keyDown(handleA, { key: ' ' });
      fireEvent.keyDown(handleA, { key: 'ArrowDown' });
      expect(onChange).toHaveBeenLastCalledWith(['b', 'a', 'c']);

      fireEvent.keyDown(handleA, { key: 'Escape' });

      expect(onChange).toHaveBeenLastCalledWith(['a', 'b', 'c']);
      expect(status()).toHaveTextContent('Move cancelled. a is back at position 1');
      expect(handleA).toHaveAttribute('aria-pressed', 'false');
    });
  });

  describe('pointer drag', () => {
    it('commits the dragged order after the settle', () => {
      vi.useFakeTimers();
      try {
        const { onReorder } = renderList();

        const handleA = handleFor('Reorder a. Position 1 of 3');

        fireEvent.pointerDown(handleA, { pointerId: 1, pointerType: 'mouse', button: 0, clientY: 0 });
        fireEvent.pointerMove(handleA, { pointerId: 1, pointerType: 'mouse', clientY: 60 });
        fireEvent.pointerUp(handleA, { pointerId: 1, pointerType: 'mouse', clientY: 60 });

        expect(onReorder).not.toHaveBeenCalled();

        act(() => {
          vi.advanceTimersByTime(170);
        });

        expect(onReorder).toHaveBeenCalledWith(['b', 'a', 'c']);
        expect(status()).toHaveTextContent('a moved to position 2 of 3');
      } finally {
        vi.useRealTimers();
      }
    });

    it('does not commit when the drag cancels', () => {
      vi.useFakeTimers();
      try {
        const { onReorder } = renderList();

        const handleA = handleFor('Reorder a. Position 1 of 3');

        fireEvent.pointerDown(handleA, { pointerId: 1, pointerType: 'mouse', button: 0, clientY: 0 });
        fireEvent.pointerMove(handleA, { pointerId: 1, pointerType: 'mouse', clientY: 60 });
        fireEvent.pointerCancel(handleA, { pointerId: 1, pointerType: 'mouse', clientY: 60 });

        act(() => {
          vi.advanceTimersByTime(170);
        });

        expect(onReorder).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
