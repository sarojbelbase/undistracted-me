import { describe, it, expect } from 'vitest';
import {
  PALETTES, DEFAULT_PALETTE_ID, paletteById, paletteOf, paletteTokens, focusPaletteVars, hexToRgbList,
} from '../../../app/theme/palettes.js';
import { shadeFor } from '../../../app/theme/shade.js';
import { sceneFor, withType } from '../../../app/utilities/wallpaper.js';

// WCAG 2.1 contrast ratio between two #rrggbb colors.
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('theme palettes', () => {
  it('have unique ids and both tones with every field', () => {
    const ids = PALETTES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    const fields = ['ground', 'surface', 'surface2', 'border', 'ink', 'sub', 'muted', 'accent', 'accentFg'];
    for (const p of PALETTES) {
      for (const tone of [p.light, p.dark]) {
        for (const f of fields) expect(tone[f], `${p.id} ${f}`).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });

  it.each(PALETTES.flatMap((p) => [[p.id, 'light', p.light], [p.id, 'dark', p.dark]]))(
    '%s %s tone keeps text readable',
    (_id, _tone, t) => {
      // Main and secondary text on cards and on the page: AA.
      expect(contrast(t.ink, t.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.sub, t.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.ink, t.ground)).toBeGreaterThanOrEqual(4.5);
      // Captions: AA for large text at least.
      expect(contrast(t.muted, t.surface)).toBeGreaterThanOrEqual(3);
      // Button labels on the accent, and the accent as a link or an icon.
      expect(contrast(t.accentFg, t.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.accent, t.surface)).toBeGreaterThanOrEqual(3);
      expect(contrast(t.accent, t.ground)).toBeGreaterThanOrEqual(3);
      // White text on the News feed card: the accent under some black.
      const shaded = `#${[1, 3, 5].map((i) => Math.round(Number.parseInt(t.accent.slice(i, i + 2), 16) * (1 - shadeFor(t.accent))).toString(16).padStart(2, '0')).join('')}`;
      expect(contrast('#ffffff', shaded)).toBeGreaterThanOrEqual(5.4);
    },
  );

  it('puts no more black on an accent than white text needs', () => {
    expect(shadeFor('#5b3a2e')).toBe(0.4);
    expect(shadeFor('#ededed')).toBeGreaterThan(0.5);
  });

  it('are twelve, Carbon with them: four even rows in Settings', () => {
    expect(PALETTES).toHaveLength(12);
    expect(paletteById('carbon').name).toBe('Carbon');
  });

  it('finds the palette of a Theme background, and none for others', () => {
    expect(paletteOf({ type: 'theme', palette: 'gruvbox' }).id).toBe('gruvbox');
    expect(paletteOf({ type: 'theme', palette: 'gone' }).id).toBe(DEFAULT_PALETTE_ID);
    expect(paletteOf({ type: 'solid' })).toBeNull();
    expect(paletteOf(undefined)).toBeNull();
    expect(paletteById('nope')).toBeNull();
  });

  it('turns a palette into page variables for the resolved mode', () => {
    const nord = paletteById('nord');
    const dark = paletteTokens(nord, true, 'paper');
    expect(dark['--w-ink-1']).toBe(nord.dark.ink);
    expect(dark['--card-bg']).toBe(nord.dark.surface);
    expect(dark['--w-accent-rgb']).toBe(hexToRgbList(nord.dark.accent));
    expect(paletteTokens(nord, false, 'paper')['--w-page-bg']).toBe(nord.light.ground);
    // Glass keeps its cards a little see-through.
    expect(paletteTokens(nord, true, 'glass')['--card-bg']).toContain('color-mix');
  });

  it('gives Focus Mode the dark tone', () => {
    const p = paletteById('solarized');
    const vars = focusPaletteVars(p);
    expect(vars['--fm-ink-1']).toBe(p.dark.ink);
    expect(vars['--w-accent']).toBe(p.dark.accent);
    expect(vars['--fm-pill-border']).toBe(p.dark.border);
  });
});

describe('Theme background scenes', () => {
  const theme = { type: 'theme', palette: 'nord' };

  it('paints plain behind the widgets and in Focus Mode', () => {
    expect(sceneFor({ canvasBg: theme }, 'canvas')).toEqual({ kind: 'solid' });
    expect(sceneFor({ canvasBg: theme, focusBg: { type: 'same' } }, 'focus')).toEqual({ kind: 'solid' });
  });

  it('lets a Focus Mode photo of its own win', () => {
    const focusBg = { type: 'custom', url: 'https://example.com/a.jpg' };
    expect(sceneFor({ canvasBg: theme, focusBg }, 'focus')).toMatchObject({ kind: 'image', url: focusBg.url });
  });

  it('keeps the palette when switching to Theme and back', () => {
    expect(withType({ type: 'solid', orbId: 'accent' }, 'theme')).toEqual({ type: 'theme', orbId: 'accent', palette: DEFAULT_PALETTE_ID });
    expect(withType({ type: 'orb', palette: 'gruvbox' }, 'theme').palette).toBe('gruvbox');
  });
});
