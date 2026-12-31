/**
 * A tap on a menu row with a flyout: the browser also sends a made-up mouse
 * enter and a click. The flyout must open once and stay open.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { ActionMenu } from '../../../app/components/ui/ActionMenu';

afterEach(cleanup);

const pointer = (el, type, pointerType) => {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(ev, 'pointerType', { value: pointerType });
  el.dispatchEvent(ev);
};

const items = [
  { label: 'Pocket', submenu: [{ label: 'Read later', onSelect: () => {} }] },
  { label: 'Folders', submenu: [{ label: 'Work', onSelect: () => {} }] },
];

const open = () => {
  const anchor = document.body.appendChild(document.createElement('button'));
  render(<ActionMenu anchor={anchor} triggerRef={{ current: anchor }} onClose={() => {}} items={items} />);
  return {
    pocket: screen.getByText('Pocket').closest('button'),
    folders: screen.getByText('Folders').closest('button'),
  };
};

const flyoutLabels = () =>
  [...document.querySelectorAll('.um-submenu .um-menu__item')].map((b) => b.textContent.trim());

describe('a menu row with a flyout, tapped', () => {
  it('opens the flyout on a tap and keeps it open after the made-up mouse events', () => {
    const { pocket } = open();

    pointer(pocket, 'pointerdown', 'touch');
    fireEvent.mouseEnter(pocket);
    fireEvent.click(pocket);

    expect(flyoutLabels()).toEqual(['Read later']);
  });

  it('a tap on another row opens its flyout instead of the first', () => {
    const { pocket, folders } = open();

    pointer(pocket, 'pointerdown', 'touch');
    fireEvent.mouseEnter(pocket);
    fireEvent.click(pocket);
    pointer(folders, 'pointerdown', 'touch');
    fireEvent.mouseEnter(folders);
    fireEvent.click(folders);

    expect(flyoutLabels()).toEqual(['Work']);
  });

  it('a mouse still opens the flyout on hover', () => {
    const { folders } = open();

    pointer(folders, 'pointerdown', 'mouse');
    fireEvent.mouseEnter(folders);

    expect(flyoutLabels()).toEqual(['Work']);
  });

  it('a laptop mouse that moves after a tap opens flyouts on hover again', async () => {
    const { pocket, folders } = open();

    pointer(pocket, 'pointerdown', 'touch');
    fireEvent.click(pocket);
    pointer(folders, 'pointermove', 'mouse');
    fireEvent.mouseEnter(folders);
    await act(async () => {});

    expect(flyoutLabels()).toEqual(['Work']);
  });

  it('a finger move does not hand hover back', () => {
    const { pocket, folders } = open();

    pointer(pocket, 'pointerdown', 'touch');
    fireEvent.click(pocket);
    pointer(folders, 'pointermove', 'touch');
    fireEvent.mouseEnter(folders);

    expect(flyoutLabels()).toEqual(['Read later']);
  });

  it('a menu is not closed by the mouse leaving it after a tap', async () => {
    vi.useFakeTimers();
    try {
      const { pocket } = open();
      pointer(pocket, 'pointerdown', 'touch');
      fireEvent.click(pocket);
      fireEvent.mouseLeave(pocket.closest('[role="menu"]'));
      act(() => { vi.advanceTimersByTime(400); });

      expect(flyoutLabels()).toEqual(['Read later']);
    } finally {
      vi.useRealTimers();
    }
  });
});
