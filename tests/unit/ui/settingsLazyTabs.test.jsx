import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { Settings } from '../../../app/components/Settings';

describe('Settings lazy tabs', () => {
  it('keeps General in the main chunk and loads AI access on demand', async () => {
    render(<Settings onClose={vi.fn()} initialTab="general" />);
    expect(screen.getByRole('tab', { name: 'General' })).toHaveAttribute('aria-selected', 'true');
    const ai = screen.getByRole('tab', { name: 'AI access' });
    fireEvent.pointerEnter(ai);
    fireEvent.click(ai);
    expect(ai).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('region', { name: 'Connection status' })).toBeInTheDocument();
  });
});

describe('Settings asked for a tab while it is open', () => {
  it('goes there again after another tab was opened', () => {
    const settings = (request) => <Settings onClose={vi.fn()} initialTab="appearance" openRequest={request} />;
    const { rerender } = render(settings(1));
    const general = screen.getByRole('tab', { name: 'General' });
    fireEvent.click(general);

    rerender(settings(2));

    expect(screen.getByRole('tab', { name: 'Appearance' })).toHaveAttribute('aria-selected', 'true');
  });
});
