/**
 * Tests for app/components/ui/EdgePicker.jsx (S-4).
 *
 * The tabs are visual (no text), so state and naming are asserted through the
 * radio roles and their aria-labels. Arrow keys are driven through the real
 * focused tab, which exercises the container handler and the roving tabindex.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EdgePicker } from '../../../app/components/ui/EdgePicker';

afterEach(cleanup);

const setup = ({ value = 'top', ...props } = {}) => {
  const onChange = vi.fn();
  const view = render(<EdgePicker value={value} onChange={onChange} {...props} />);
  return { onChange, ...view };
};

// Controlled wrapper: selection state and the derived tabindex move together.
const Controlled = ({ initial = 'top', onChange }) => {
  const [value, setValue] = useState(initial);
  return (
    <EdgePicker
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
};

const tab = (name) => screen.getByRole('radio', { name });

describe('EdgePicker', () => {
  it('renders four radios in a group named for the notch position', () => {
    setup();

    const group = screen.getByRole('radiogroup', { name: 'Notch position' });
    expect(group).toHaveClass('um-edge');
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    ['Top', 'Bottom', 'Left', 'Right'].forEach((name) => {
      expect(tab(name)).toBeInTheDocument();
    });
  });

  it('accepts a caller-provided group name', () => {
    setup({ ariaLabel: 'Where the strip hangs' });

    expect(
      screen.getByRole('radiogroup', { name: 'Where the strip hangs' }),
    ).toBeInTheDocument();
  });

  it('marks only the selected tab checked and focusable', () => {
    setup({ value: 'bottom' });

    expect(tab('Bottom')).toHaveAttribute('aria-checked', 'true');
    expect(tab('Bottom')).toHaveAttribute('tabindex', '0');
    ['Top', 'Left', 'Right'].forEach((name) => {
      expect(tab(name)).toHaveAttribute('aria-checked', 'false');
      expect(tab(name)).toHaveAttribute('tabindex', '-1');
    });
  });

  it('calls onChange with the clicked edge', async () => {
    const user = userEvent.setup();
    const { onChange } = setup();

    await user.click(tab('Left'));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('left');
  });

  it('cycles forward with Arrow Right and wraps at the end', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Controlled initial="top" onChange={onChange} />);

    tab('Top').focus();
    await user.keyboard('{ArrowRight}');

    expect(onChange).toHaveBeenLastCalledWith('bottom');
    expect(tab('Bottom')).toHaveAttribute('aria-checked', 'true');
    expect(tab('Bottom')).toHaveAttribute('tabindex', '0');
    expect(tab('Top')).toHaveAttribute('tabindex', '-1');
    expect(tab('Bottom')).toHaveFocus();

    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');

    expect(onChange).toHaveBeenLastCalledWith('top');
    expect(tab('Top')).toHaveAttribute('aria-checked', 'true');
  });

  it('cycles backward with Arrow Left and Arrow Up and wraps at the start', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Controlled initial="top" onChange={onChange} />);

    tab('Top').focus();
    await user.keyboard('{ArrowLeft}');

    expect(onChange).toHaveBeenLastCalledWith('right');
    expect(tab('Right')).toHaveAttribute('aria-checked', 'true');
    expect(tab('Right')).toHaveFocus();

    await user.keyboard('{ArrowUp}');

    expect(onChange).toHaveBeenLastCalledWith('left');
    expect(tab('Left')).toHaveFocus();
  });

  it('cycles forward with Arrow Down', async () => {
    const user = userEvent.setup();
    const { onChange } = setup({ value: 'left' });

    tab('Left').focus();
    await user.keyboard('{ArrowDown}');

    expect(onChange).toHaveBeenCalledWith('right');
  });
});
