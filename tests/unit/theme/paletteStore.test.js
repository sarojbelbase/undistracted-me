import { describe, it, expect, beforeEach } from 'vitest';
import { useSettingsStore } from '../../../app/store';
import { paletteById } from '../../../app/theme/palettes';
import { retroColor } from '../../../app/theme/retro';

const root = document.documentElement;
const css = (name) => root.style.getPropertyValue(name);
const store = () => useSettingsStore.getState();

beforeEach(() => {
  useSettingsStore.setState({ mode: 'dark' });
  store().setCardStyle('paper');
});

describe('Solid in the settings store', () => {
  it('repaints the page with the palette and takes it back off', () => {
    store().setPalette('gruvbox');
    store().setCardStyle('solid');
    const { dark } = paletteById('gruvbox');
    expect(root.dataset.palette).toBe('gruvbox');
    expect(css('--w-accent')).toBe(dark.accent);
    expect(css('--w-page-bg')).toBe(dark.ground);

    store().setCardStyle('paper');
    expect(root.dataset.palette).toBeUndefined();
    expect(css('--w-accent')).not.toBe(dark.accent);
    expect(css('--notes-page')).toBe('');
  });

  it('switches palettes in place', () => {
    store().setCardStyle('solid');
    store().setPalette('nord');
    store().setPalette('solarized');
    expect(root.dataset.palette).toBe('solarized');
  });
});

describe('Retro in the settings store', () => {
  it('takes the highlight and gives it back', () => {
    store().setCardStyle('retro');
    store().setRetroAccent('olive');
    expect(css('--w-pick')).toBe(retroColor('olive').hex);
    // The accent of the settings waits for a style that uses it.
    expect(css('--w-accent')).toBe('#ffffff');

    store().setCardStyle('glass');
    expect(css('--w-pick')).toBe('');
    expect(css('--w-mono')).toBe('');
  });
});
