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

describe('the / key', () => {
  const slash = (target = window) => fireEvent.keyDown(target, { key: '/' });

  it('opens search and does not close it again', () => {
    renderHook(() => useCommandPalette());
    slash();
    expect(useUIStore.getState().commandPaletteOpen).toBe(true);
    slash();
    expect(useUIStore.getState().commandPaletteOpen).toBe(true);
  });

  it('types a slash inside a field', () => {
    renderHook(() => useCommandPalette());
    document.body.innerHTML = '<input id="f">';
    slash(document.getElementById('f'));
    expect(useUIStore.getState().commandPaletteOpen).toBe(false);
  });

  it('leaves an open dialog alone', () => {
    renderHook(() => useCommandPalette());
    document.body.innerHTML = '<dialog open></dialog>';
    slash();
    expect(useUIStore.getState().commandPaletteOpen).toBe(false);
  });
});
