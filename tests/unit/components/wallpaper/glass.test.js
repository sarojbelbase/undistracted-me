import { describe, expect, it } from 'vitest';
import { glassVars, strength } from '../../../../app/components/wallpaper/glass';
import { THEME_PROFILES } from '../../../../app/theme/profiles';

const on = { view: 'canvas', isDark: true, solid: '#111', page: '#222' };
const picture = { kind: 'image', src: 'blob:1' };
const look = { src: 'data:image/webp;base64,AA', low: 0.1, high: 0.6 };
const alpha = (vars) => Number(vars.pic.match(/\/ ([\d.]+)\)/)[1]);

describe('the glass style over a picture', () => {
  it('gives the cards the frosted copy, with the color baked in', () => {
    const vars = glassVars(picture, look, on);
    expect(vars.src).toBe(`url("${look.src}")`);
    expect(vars.pic).toMatch(/^linear-gradient\(.*\), url\("data:/);
    expect(vars.bar).toBe(vars.pic);
  });

  it('takes more color over a picture the text would be lost on', () => {
    const dark = (high) => alpha(glassVars(picture, { ...look, high }, on));
    expect(dark(1)).toBeGreaterThan(dark(0.7));
    expect(dark(0.7)).toBeGreaterThan(dark(0.2));
    const light = (low) => alpha(glassVars(picture, { ...look, low }, { ...on, isDark: false }));
    expect(light(0)).toBeGreaterThan(light(0.6));
  });

  it('expects the worst of a picture it could not read', () => {
    const vars = glassVars(picture, '', on);
    expect(vars.pic).toContain('url("blob:1")');
    expect(alpha(vars)).toBe(alpha(glassVars(picture, { ...look, low: 0, high: 1 }, on)));
  });

  it('is dark in Focus Mode, also when the page is light', () => {
    const vars = glassVars(picture, look, { ...on, view: 'focus', isDark: false });
    expect(vars.pic).toContain('rgb(14 14 18');
  });

  it('never shows the small picture of the list', () => {
    for (const kind of ['preview', 'image']) {
      const vars = glassVars({ kind, thumb: 'https://x/t.jpg' }, null, on);
      expect(vars.src).toBe('none');
      expect(vars.pic).toBe('none');
    }
  });

  it('has nothing to draw over plain and motion, but the bars stay closed', () => {
    for (const kind of ['solid', 'orb']) {
      const vars = glassVars({ kind }, null, on);
      expect(vars.pic).toBe('none');
      expect(vars.src).toBe('none');
      expect(vars.bar).toContain(kind === 'orb' ? '#222' : '#111');
    }
  });

  it('never goes past what still looks like glass', () => {
    expect(strength({ tone: 0.12 }, { low: 0, high: 1 })).toBeLessThanOrEqual(0.8);
    expect(strength({ tone: 0.12 }, { low: 0, high: 0 })).toBeGreaterThanOrEqual(0.4);
  });
});

describe('the styles', () => {
  // What one leaves out would fall back to the stylesheet, which knows Paper only.
  it('all set at least the variables of Paper', () => {
    const names = (style, mode) => Object.keys(THEME_PROFILES[style][mode]).sort();
    for (const mode of ['light', 'dark', 'focus']) {
      for (const style of ['glass', 'retro', 'solid']) {
        const missing = names('paper', mode).filter((name) => !names(style, mode).includes(name));
        expect(missing, `${style} ${mode}`).toEqual([]);
      }
    }
  });
});
