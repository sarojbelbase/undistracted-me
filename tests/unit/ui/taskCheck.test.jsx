/**
 * Tests for app/components/ui/TaskCheck.jsx (5.1.0).
 *
 * The visible ring and tick are decorative, so state and naming are asserted
 * through the real checkbox input and the hit target through the label class.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TaskCheck } from '../../../app/components/ui/TaskCheck';

afterEach(cleanup);

const setup = (props = {}) => {
  const onChange = vi.fn();
  const { container } = render(<TaskCheck onChange={onChange} {...props} />);
  return {
    onChange,
    container,
    checkbox: container.querySelector('input[type="checkbox"]'),
  };
};

describe('TaskCheck', () => {
  it('renders a checkbox in the open state with the 24px hit target', () => {
    const { checkbox, container } = setup();

    expect(checkbox).not.toBeChecked();
    expect(checkbox).toHaveAttribute('aria-label', 'Mark as done');

    const label = container.firstElementChild;
    expect(label.tagName).toBe('LABEL');
    expect(label).toHaveClass('um-check');
    expect(checkbox.closest('.um-check')).toBe(label);
    expect(label.querySelector('.um-check__ring')).toHaveClass('um-check__ring');
  });

  it('reflects the done state in the checkbox and its label', () => {
    const { checkbox } = setup({ checked: true });

    expect(checkbox).toBeChecked();
    expect(checkbox).toHaveAttribute('aria-label', 'Mark as not done');
  });

  it('uses a caller-provided accessible name', () => {
    const { checkbox } = setup({ label: 'Mark "Ship release" as done' });

    expect(checkbox).toHaveAttribute('aria-label', 'Mark "Ship release" as done');
  });

  it('exposes the real input as a checkbox with an accessible name', () => {
    setup();
    expect(screen.getByRole('checkbox', { name: 'Mark as done' })).toBeInTheDocument();
  });

  it('fires onChange when toggled', async () => {
    const user = userEvent.setup();
    const { checkbox, onChange } = setup();

    await user.click(checkbox);

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('fires onChange when toggled from the keyboard with Space', async () => {
    const user = userEvent.setup();
    const { checkbox, onChange } = setup();

    checkbox.focus();
    await user.keyboard(' ');

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('blocks the change when disabled', async () => {
    const user = userEvent.setup();
    const { checkbox, onChange } = setup({ disabled: true });

    expect(checkbox).toBeDisabled();
    expect(checkbox.closest('.um-check')).toHaveClass('um-check--disabled');

    await user.click(checkbox);

    expect(onChange).not.toHaveBeenCalled();
  });

  it('appends className and forwards the rest props to the label', () => {
    const { container } = setup({ className: 'um-task-row__check', 'data-testid': 'check' });

    const label = container.firstElementChild;
    expect(label).toHaveClass('um-check', 'um-task-row__check');
    expect(label).toHaveAttribute('data-testid', 'check');
  });
});
