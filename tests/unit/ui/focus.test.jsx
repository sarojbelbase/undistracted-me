/**
 * Where the keyboard lands: a dialog's field gets it, and Enter presses the
 * button that has it.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { Modal } from '../../../app/components/ui/Modal';
import { Input } from '../../../app/components/ui/Input';
import { Textarea } from '../../../app/components/ui/Textarea';
import { ActionMenu } from '../../../app/components/ui/ActionMenu';

afterEach(cleanup);

describe('a dialog with a field that asks for focus', () => {
  it.each([
    ['an input', <Input key="i" autoFocus aria-label="Name" />],
    ['a pill input', <Input key="p" pill autoFocus aria-label="Name" />],
    ['a textarea', <Textarea key="t" autoFocus aria-label="Name" />],
  ])('leaves it on %s', (_, field) => {
    render(
      <Modal onClose={() => {}}>
        <button type="button">Close</button>
        {field}
      </Modal>,
    );

    expect(document.activeElement).toBe(screen.getByLabelText('Name'));
  });

  it('takes it to the first control when no field asks', () => {
    render(
      <Modal onClose={() => {}}>
        <button type="button">Close</button>
        <Input aria-label="Name" />
      </Modal>,
    );

    expect(document.activeElement).toBe(screen.getByText('Close'));
  });
});

describe('a row menu', () => {
  const open = () => {
    const edit = vi.fn();
    const remove = vi.fn();
    const anchor = document.body.appendChild(document.createElement('button'));
    render(
      <ActionMenu
        anchor={anchor}
        triggerRef={{ current: anchor }}
        onClose={() => {}}
        items={[
          { label: 'Edit', onSelect: edit },
          { content: <button type="button" onClick={remove}>Delete</button> },
        ]}
      />,
    );
    return { edit, remove };
  };

  it('takes focus when a menu kept on the page is opened later', async () => {
    const anchor = document.body.appendChild(document.createElement('button'));
    const items = [{ label: 'Start', onSelect: () => {} }];
    const { rerender } = render(<ActionMenu anchor={null} onClose={() => {}} items={items} />);
    anchor.focus();

    rerender(<ActionMenu anchor={anchor} onClose={() => {}} items={items} />);
    await act(async () => {});

    expect(document.activeElement).toBe(screen.getByText('Start').closest('button'));
  });

  it('does not run the highlighted item when Enter is pressed on another button', async () => {
    const { edit } = open();
    await act(async () => {});
    const button = screen.getByText('Delete');
    button.focus();

    const notPrevented = fireEvent.keyDown(button, { key: 'Enter' });

    expect(edit).not.toHaveBeenCalled();
    expect(notPrevented).toBe(true); // the browser presses the focused button
  });

  it('opens a submenu with Enter', async () => {
    const anchor = document.body.appendChild(document.createElement('button'));
    const close = vi.fn();
    render(
      <ActionMenu
        anchor={anchor}
        onClose={close}
        items={[{ label: 'Show in', checklist: [{ label: 'Work', onSelect: () => {} }] }]}
      />,
    );
    await act(async () => {});

    fireEvent.keyDown(screen.getByText('Show in').closest('button'), { key: 'Enter' });

    expect(await screen.findByText('Work')).toBeTruthy();
    expect(close).not.toHaveBeenCalled();
  });

  it('runs the item that has focus', async () => {
    const { edit } = open();
    await act(async () => {});

    fireEvent.keyDown(screen.getByText('Edit').closest('button'), { key: 'Enter' });

    expect(edit).toHaveBeenCalledTimes(1);
  });
});
