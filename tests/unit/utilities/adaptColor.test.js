import { describe, it, expect } from 'vitest';
import {
  apcaY,
  apcaLc,
  rgbToOklab,
  oklchToRgb,
  regionStats,
  flatStats,
  solveInk,
  solveAccent,
} from '../../../app/utilities/adaptColor';

const lcOf = (txt, bg) => apcaLc(apcaY(...txt), apcaY(...bg));
const hueOf = (rgb) => {
  const { a, b } = rgbToOklab(...rgb);
  return Math.atan2(b, a);
};

/** Region built from a list of rgb patches (each one cell). */
const region = (patches) => {
  const ys = new Float32Array(patches.length);
  const labs = new Float32Array(patches.length * 3);
  patches.forEach((p, i) => {
    ys[i] = apcaY(...p);
    const { L, a, b } = rgbToOklab(...p);
    labs.set([L, a, b], i * 3);
  });
  return regionStats(ys, labs);
};

describe('APCA', () => {
  it('matches the reference values for black/white', () => {
    expect(lcOf([0, 0, 0], [255, 255, 255])).toBeCloseTo(106.04, 1);
    expect(lcOf([255, 255, 255], [0, 0, 0])).toBeCloseTo(-107.88, 1);
  });

  it('is polarity aware and returns 0 for identical colours', () => {
    expect(lcOf([136, 136, 136], [136, 136, 136])).toBe(0);
    expect(lcOf([17, 17, 17], [200, 200, 200])).toBeGreaterThan(0);
    expect(lcOf([240, 240, 240], [40, 40, 40])).toBeLessThan(0);
  });
});

describe('OKLab', () => {
  it('round-trips in-gamut colours', () => {
    for (const rgb of [[200, 60, 40], [20, 120, 220], [240, 240, 240], [12, 12, 12]]) {
      const { L, a, b } = rgbToOklab(...rgb);
      const back = oklchToRgb(L, Math.hypot(a, b), Math.atan2(b, a));
      back.forEach((v, i) => expect(Math.abs(v - rgb[i])).toBeLessThanOrEqual(1));
    }
  });

  it('pulls out-of-gamut chroma back into sRGB', () => {
    const rgb = oklchToRgb(0.95, 0.4, 2.5);
    rgb.forEach((v) => expect(v).toBeGreaterThanOrEqual(0));
    rgb.forEach((v) => expect(v).toBeLessThanOrEqual(255));
  });
});

describe('solveInk', () => {
  it('chooses light ink on a dark backdrop and dark ink on a light one', () => {
    expect(solveInk(flatStats([15, 20, 40])).polarity).toBe('light');
    expect(solveInk(flatStats([235, 238, 242])).polarity).toBe('dark');
  });

  it('chooses dark ink on a mid blue sky (the old luminance cut chose white)', () => {
    expect(solveInk(flatStats([130, 170, 220])).polarity).toBe('dark');
  });

  it('meets the APCA target for every tier on a flat backdrop', () => {
    const bg = [30, 40, 70];
    const { inks } = solveInk(flatStats(bg));
    const targets = [88, 80, 72, 64, 56, 48];
    inks.forEach((ink, i) => expect(Math.abs(lcOf(ink, bg))).toBeGreaterThanOrEqual(targets[i] - 1));
    // Tiers step down in contrast, so hierarchy survives.
    for (let i = 1; i < inks.length; i++) {
      expect(Math.abs(lcOf(inks[i], bg))).toBeLessThanOrEqual(Math.abs(lcOf(inks[i - 1], bg)) + 0.5);
    }
  });

  it('tints the ink with the backdrop hue instead of pure white/black', () => {
    const bg = [30, 60, 140]; // deep blue
    const { inks } = solveInk(flatStats(bg));
    const ink6 = inks[5];
    expect(new Set(ink6).size).toBeGreaterThan(1); // not neutral grey
    expect(Math.abs(hueOf(ink6) - hueOf(bg))).toBeLessThan(0.35);
  });

  it('raises no scrim on a clean backdrop and a scrim on a busy one', () => {
    expect(solveInk(flatStats([10, 10, 14])).scrim).toBe(0);
    const busy = region([
      ...Array(10).fill([250, 250, 250]),
      ...Array(10).fill([20, 25, 20]),
      ...Array(10).fill([140, 150, 150]),
    ]);
    const r = solveInk(busy);
    expect(r.scrim).toBeGreaterThan(0.1);
    expect(r.halo).toBeGreaterThan(0.5);
  });

  it('holds its polarity near the crossover (hysteresis)', () => {
    // Light and dark ink score within the switch margin here.
    const mid = flatStats([125, 165, 215]);
    expect(solveInk(mid, 'light').polarity).toBe('light');
    expect(solveInk(mid, 'dark').polarity).toBe('dark');
  });
});

describe('solveAccent', () => {
  it('keeps a readable accent as is', () => {
    const accent = [255, 200, 58]; // Banana, dark-mode variant
    const { rgb } = solveAccent(accent, flatStats([10, 10, 12]), 'light');
    expect(rgb).toEqual(accent);
  });

  it('moves lightness, not hue, until the accent clears its target', () => {
    const accent = [181, 78, 0]; // dark orange on a dark backdrop: too dim
    const bg = [20, 20, 24];
    const { rgb, fg } = solveAccent(accent, flatStats(bg), 'light');
    expect(Math.abs(lcOf(rgb, bg))).toBeGreaterThanOrEqual(59);
    expect(Math.abs(hueOf(rgb) - hueOf(accent))).toBeLessThan(0.15);
    expect(Math.abs(lcOf(fg, rgb))).toBeGreaterThan(40);
  });
});
