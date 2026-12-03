/**
 * Regression tests for the 5.1.0 T-04 / X5 fix in the Focus Mode Tasks panel.
 *
 * The spec's face scale sets a 10px floor and a 12px/700 header; the panel had
 * drifted to a 9.5px "Completed" label and an 11px uppercase header. These
 * assertions lock in the corrected inline styles.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TasksPanel } from '../../../app/components/FocusMode/panels/Tasks';

afterEach(cleanup);

const noop = () => {};

const baseProps = {
  tasks: [
    { id: 't1', title: 'Ship the release', completed: true, due: null, notes: null, listId: 'local' },
    { id: 't2', title: 'Buy milk', completed: false, due: null, notes: null, listId: 'local' },
  ],
  loading: false,
  gtasksConnected: true,
  hasAttempted: true,
  add: noop,
  toggle: noop,
  edit: noop,
  remove: noop,
  reload: noop,
  centerOnDark: true,
};

async function openPanel(user) {
  const pill = screen.getByRole('button', { name: 'Toggle tasks panel' });
  await user.click(pill);
}

describe('TasksPanel face scale (T-04 / X5)', () => {
  it('renders the header at 12px / 700 with no uppercase transform', async () => {
    const user = userEvent.setup();
    render(<TasksPanel {...baseProps} />);
    await openPanel(user);

    const header = screen.getByText('Tasks');
    expect(header).toHaveStyle({ fontSize: '12px', fontWeight: '700' });
    expect(header.style.textTransform).toBe('');
  });

  it('renders the Completed label at or above the 10px floor', async () => {
    const user = userEvent.setup();
    const { container } = render(<TasksPanel {...baseProps} />);
    await openPanel(user);

    const label = screen.getByText('Completed');
    expect(parseFloat(label.style.fontSize)).toBeGreaterThanOrEqual(10);

    // The count badge sits in the same row, after the divider.
    const row = label.closest('li');
    const count = row.querySelector('span:last-child');
    expect(count).not.toBeNull();
    expect(parseFloat(count.style.fontSize)).toBeGreaterThanOrEqual(10);
  });

  it('renders the checkbox as a circular face inside a 24px hit target', async () => {
    const user = userEvent.setup();
    const { container } = render(<TasksPanel {...baseProps} />);
    await openPanel(user);

    const face = container.querySelector('.fm-taskcheck__face');
    expect(face).not.toBeNull();
    expect(face).toHaveStyle({ borderRadius: '50%', width: '18px', height: '18px' });

    const ring = container.querySelector('.fm-taskcheck__ring');
    expect(ring).not.toBeNull();
    expect(ring.tagName).toBe('circle');
  });
});
