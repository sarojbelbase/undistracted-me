import { describe, it, expect } from 'vitest';
import { contrast, luminance } from '../../../app/utilities/contrast';
import { WIDGET_TYPES } from '../../../app/widgets';
import { mono, onMono } from '../../../app/theme/mono';
import {
  RETRO_BLACK, RETRO_COLORS, RETRO_TILES, RETRO_WHITE,
  inksOn, pickVars, retroCardVars, retroFill, retroInk, retroPanelVars,
} from '../../../app/theme/retro';

const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const ratio = (a, b) => contrast(luminance(rgb(a)), luminance(rgb(b)));

describe('the twelve colors', () => {
  it('are the ones that were asked for', () => {
    expect(RETRO_COLORS.map((c) => c.hex)).toEqual([
      '#f2cfc9', '#dea2a6', '#dd785b', '#ea994d', '#efd353', '#c4c66a',
      '#b8caa5', '#b4d8d4', '#80a4aa', '#d2cbe3', '#a299b8', '#c4b28e',
    ]);
  });

  it.each(RETRO_TILES)('$name: every ink on it keeps 4.5 to 1, on a hovered row too', ({ hex }) => {
    const t = inksOn(hex);
    expect([RETRO_BLACK, RETRO_WHITE]).toContain(t.ink);
    for (const ink of [t.ink, t.muted]) {
      expect(ratio(ink, hex)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(ink, t.raised)).toBeGreaterThanOrEqual(4.5);
    }
    // The edge of a field: 3 to 1 is asked of what is not text.
    expect(ratio(t.edge, hex)).toBeGreaterThanOrEqual(3);
  });

  it('are written on in black, and only black itself in white', () => {
    for (const { hex } of RETRO_COLORS) expect(retroInk(hex)).toBe(RETRO_BLACK);
    expect(retroInk(RETRO_BLACK)).toBe(RETRO_WHITE);
    expect(retroInk(RETRO_WHITE)).toBe(RETRO_BLACK);
  });
});

describe('the color of a widget', () => {
  it('is one of the twelve for every widget there is', () => {
    const hexes = RETRO_COLORS.map((c) => c.hex);
    for (const type of Object.values(WIDGET_TYPES)) {
      const { type: id } = typeof type === 'string' ? { type } : type;
      expect(hexes).toContain(retroFill(id));
    }
  });

  it('is the picked one, and the automatic one again when that is unknown', () => {
    expect(retroFill('clock', 'black')).toBe(RETRO_BLACK);
    expect(retroFill('clock', 'gone')).toBe(retroFill('clock'));
    expect(retroFill('clock', '')).toBe(retroFill('clock'));
  });

  it('tells bookmarks apart by their address, always the same way', () => {
    const github = retroFill('bookmark', '', 'https://github.com');
    expect(retroFill('bookmark', '', 'https://github.com')).toBe(github);
    const some = new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((n) => retroFill('bookmark', '', `https://${n}.com`)));
    expect(some.size).toBeGreaterThan(3);
  });
});

describe('the variables', () => {
  it('leave one ink on a card, and none of the other colors', () => {
    const vars = retroCardVars('#dd785b');
    for (const name of ['--w-ink-1', '--w-ink-3', '--w-ink-5', '--w-accent', '--w-danger', '--w-success', '--w-sunrise', '--w-mono']) {
      expect(vars[name], name).toBe(RETRO_BLACK);
    }
    // On the ink itself stands the other one, never the color of the card.
    expect(vars['--w-on-mono']).toBe(RETRO_WHITE);
    expect(vars['--w-mono-bg']).toBe('#dd785b');
    expect(vars['--w-mono-rgb']).toBe('20 19 18');
    // The same object each time: a card that renders again changes nothing.
    expect(retroCardVars('#dd785b')).toBe(vars);
    expect(retroPanelVars('#dd785b')).toBe(retroPanelVars('#dd785b'));
  });

  it('paint a Focus Mode panel in the same color with the same ink', () => {
    const vars = retroPanelVars('#c4c66a');
    expect(vars['--fm-card-bg']).toBe('#c4c66a');
    expect(vars['--fm-stock-up']).toBe(RETRO_BLACK);
    expect(vars['--fm-stock-down']).toBe(RETRO_BLACK);
    expect(vars['--fm-pill-ink']).toBe(RETRO_BLACK);
  });

  it('put black or white on the accent, whichever reads better', () => {
    expect(pickVars('#FFC83A')).toEqual({ '--w-pick': '#FFC83A', '--w-pick-fg': RETRO_BLACK });
    expect(pickVars('#C6262E')).toEqual({ '--w-pick': '#C6262E', '--w-pick-fg': '#ffffff' });
  });

  it('are read with the color of the other styles behind them', () => {
    expect(mono('#4285f4')).toBe('var(--w-mono, #4285f4)');
    expect(onMono('#ffffff')).toBe('var(--w-on-mono, #ffffff)');
  });
});
