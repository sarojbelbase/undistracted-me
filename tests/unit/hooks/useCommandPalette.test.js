/** Ctrl or Cmd + K opens the command palette, but not underneath the tour. */
import { describe, it, expect, afterEach } from 'vitest';
import { renderHook, cleanup, fireEvent } from '@testing-library/react';
import { useCommandPalette } from '../../../app/hooks/useCommandPalette';
import { useUIStore } from '../../../app/store/useUIStore';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  useUIStore.setState({ commandPaletteOpen: false });
});

const press = () => fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

describe('useCommandPalette', () => {
  it('opens and closes on Ctrl+K', () => {
    renderHook(() => useCommandPalette());
    press();
    expect(useUIStore.getState().commandPaletteOpen).toBe(true);
    press();
    expect(useUIStore.getState().commandPaletteOpen).toBe(false);
  });

  it('stays shut while the tour is showing', () => {
    renderHook(() => useCommandPalette());
    document.body.innerHTML = '<div class="qt2-overlay"></div>';
    press();
    expect(useUIStore.getState().commandPaletteOpen).toBe(false);
  });
});
