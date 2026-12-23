import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Widgets } from '../../../app/components/settings/Widgets';
import { useUIStore } from '../../../app/store/useUIStore';
import { STORAGE_KEYS } from '../../../app/constants/storageKeys';

const confirmReset = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Reset layout' }));
  fireEvent.click(screen.getByRole('button', { name: /confirm/i }));
};

describe('Reset layout', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('forgets the saved positions and tells the grid once', () => {
    localStorage.setItem(STORAGE_KEYS.WIDGET_LAYOUT, '{"lg":[]}');
    const before = useUIStore.getState().layoutResetRequest;
    render(<Widgets />);
    confirmReset();
    expect(localStorage.getItem(STORAGE_KEYS.WIDGET_LAYOUT)).toBeNull();
    expect(useUIStore.getState().layoutResetRequest).toBe(before + 1);
  });
});
