import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { GlanceTile } from '../../../app/components/ui/GlanceTile.jsx';

describe('GlanceTile', () => {
  it('shows the value, label and sub line', () => {
    render(<GlanceTile value="4" label="tasks" sub="next: Pay rent" />);
    expect(screen.getByText('4')).toBeTruthy();
    expect(screen.getByText('tasks')).toBeTruthy();
    expect(screen.getByText('next: Pay rent')).toBeTruthy();
  });
  it('is a button that fires onClick when given a handler', () => {
    const onClick = vi.fn();
    render(<GlanceTile value="4" label="tasks" onClick={onClick} ariaLabel="Open tasks" />);
    fireEvent.click(screen.getByRole('button', { name: 'Open tasks' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
  it('is not a button without a handler', () => {
    render(<GlanceTile value="4" label="tasks" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('marks the row layout for strips', () => {
    const { container } = render(<GlanceTile value="4" label="tasks" row />);
    expect(container.firstChild.className).toContain('um-glance--row');
  });
});
