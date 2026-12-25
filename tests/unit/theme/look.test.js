import { describe, it, expect } from 'vitest';
import { cleanLook, paletteFor, styleOf } from '../../../app/theme/look';
import { focusVars, lookVars } from '../../../app/theme/paint';
import { paletteById } from '../../../app/theme/palettes';

describe('cleanLook', () => {
  it('knows the four styles, and the old names of them', () => {
    expect(['paper', 'glass', 'retro', 'solid'].map(styleOf)).toEqual(['paper', 'glass', 'retro', 'solid']);
    expect(styleOf('comic')).toBe('retro');
    expect(styleOf('adapt')).toBe('paper');
    expect(styleOf(undefined)).toBe('paper');
  });

  it('touches only what is stored', () => {
    expect(cleanLook({ mode: 'dark' })).toEqual({ mode: 'dark' });
    expect(cleanLook(null)).toBeNull();
    expect(cleanLook({ palette: 'gone' })).toEqual({ palette: 'nord' });
  });

  it('keeps the accent of each mode when it renames a style', () => {
    const { modePrefs } = cleanLook({ modePrefs: { light: { accent: 'Mint', cardStyle: 'comic' }, dark: { accent: 'Cocoa' } } });
    expect(modePrefs).toEqual({ light: { accent: 'Mint', cardStyle: 'retro' }, dark: { accent: 'Cocoa' } });
  });
});

describe('the paint of a look', () => {
  const look = { accent: 'Mint', palette: 'dracula' };

  it('takes the accent of the settings in Paper and Glass only', () => {
    const accent = (cardStyle) => lookVars({ ...look, cardStyle }, true)['--w-accent'];
    expect(accent('paper')).toBe(accent('glass'));
    expect(accent('solid')).toBe(paletteById('dracula').dark.accent);
    expect(accent('retro')).toBe('#ffffff');
  });

  it('keeps the accent for what is on or picked in Retro, with black or white on it', () => {
    for (const cardStyle of ['paper', 'glass', 'solid']) {
      const vars = { ...lookVars({ ...look, cardStyle }, false), ...focusVars({ ...look, cardStyle }) };
      expect(Object.keys(vars).filter((name) => /^--w-(pick|mono|on-mono)/.test(name)), cardStyle).toEqual([]);
    }
    expect(lookVars({ ...look, cardStyle: 'retro' }, false)).toMatchObject({ '--w-pick': '#157A6A', '--w-pick-fg': '#ffffff', '--w-mono': '#141312' });
    // Focus Mode is dark in light mode too, so its ink is white.
    expect(focusVars({ ...look, cardStyle: 'retro' })).toMatchObject({ '--w-pick': '#3DCFB8', '--w-pick-fg': '#141312', '--w-mono': '#ffffff' });
  });

  it('paints Focus Mode in the dark tone of the palette', () => {
    const { dark } = paletteFor({ ...look, cardStyle: 'solid' });
    expect(focusVars({ ...look, cardStyle: 'solid' })).toMatchObject({ '--fm-card-bg': dark.surface, '--fm-ink-1': dark.ink });
  });

  it('works for a style that is gone', () => {
    expect(lookVars({ ...look, cardStyle: 'comic' }, false)).toEqual(lookVars({ ...look, cardStyle: 'retro' }, false));
  });
});
