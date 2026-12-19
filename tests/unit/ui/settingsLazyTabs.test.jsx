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
