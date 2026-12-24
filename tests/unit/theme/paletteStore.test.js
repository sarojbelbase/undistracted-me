import { describe, it, expect } from 'vitest';
import { useSettingsStore } from '../../../app/store';
import { paletteById } from '../../../app/theme/palettes';

const root = document.documentElement;

describe('Theme background in the settings store', () => {
  it('repaints the page with the palette and takes it back off', () => {
    useSettingsStore.setState({ mode: 'dark' });
    useSettingsStore.getState().setCanvasBg({ type: 'theme', palette: 'gruvbox' });
    expect(root.dataset.palette).toBe('gruvbox');
    expect(root.style.getPropertyValue('--w-accent')).toBe(paletteById('gruvbox').dark.accent);
    expect(root.style.getPropertyValue('--w-page-bg')).toBe(paletteById('gruvbox').dark.ground);

    useSettingsStore.getState().setCanvasBg({ type: 'solid', orbId: 'accent', url: null });
    expect(root.dataset.palette).toBeUndefined();
    expect(root.style.getPropertyValue('--w-accent')).not.toBe(paletteById('gruvbox').dark.accent);
  });

  it('switches palettes in place', () => {
    useSettingsStore.getState().setCanvasBg({ type: 'theme', palette: 'nord' });
    useSettingsStore.getState().setCanvasBg({ type: 'theme', palette: 'solarized' });
    expect(root.dataset.palette).toBe('solarized');
  });
});
