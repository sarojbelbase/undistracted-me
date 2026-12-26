import { describe, it, expect, beforeEach } from 'vitest';
import { useSettingsStore } from '../../../app/store';
import { paletteById } from '../../../app/theme/palettes';
import { resolveAccentHex } from '../../../app/constants/accents';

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
  it('keeps the accent that was picked last for what is on, and gives it back', () => {
    store().setAccent('Lime');
    store().setCardStyle('retro');
    expect(css('--w-pick')).toBe(resolveAccentHex('Lime', true));
    expect(css('--w-accent')).toBe('#ffffff');

    store().setCardStyle('glass');
    expect(css('--w-pick')).toBe('');
    expect(css('--w-mono')).toBe('');
    expect(css('--w-accent')).toBe(resolveAccentHex('Lime', true));
  });
});
