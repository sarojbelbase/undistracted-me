import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { EmptyFace } from '../../../app/widgets/weather/EmptyFace';

const base = { icon: <i />, line: 'Add a feed', verb: 'Add feed', actionLabel: 'Add a feed now' };

describe('EmptyFace', () => {
  it('1x1: the whole tile is the action, labelled with the verb', () => {
    const onAction = vi.fn();
    render(<EmptyFace {...base} cols={1} rows={1} onAction={onAction} />);
    expect(screen.getByText('Add feed')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add a feed' }));
    expect(onAction).toHaveBeenCalledOnce();
  });

  it('2x1 and 2x2: the line plus a labelled action button', () => {
    for (const rows of [1, 2]) {
      const { unmount } = render(<EmptyFace {...base} cols={2} rows={rows} onAction={() => {}} />);
      expect(screen.getByText('Add a feed')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Add a feed now' })).toBeTruthy();
      unmount();
    }
  });

  it('renders no button when there is no action', () => {
    render(<EmptyFace {...base} cols={2} rows={2} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
