import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { backdrop, moonPhase, skyKind, skyLook, skyTint, sunHeight } from '../../../app/widgets/weather/sky/look';
import { Sky } from '../../../app/widgets/weather/sky/Sky';
import { contrast, luminance } from '../../../app/utilities/contrast';
import { PALETTES } from '../../../app/theme/palettes';
import { RETRO_COLORS, inksOn } from '../../../app/theme/retro';

const openSky = vi.fn();
vi.mock('../../../app/widgets/weather/sky/renderer', () => ({ openSky: (...args) => openSky(...args) }));

afterEach(() => { vi.unstubAllGlobals(); openSky.mockReset(); });

const CODES = { clear: 0, partly: 2, cloudy: 3, fog: 45, drizzle: 51, rain: 63, snow: 73, thunder: 95 };
const HEIGHTS = [-1, -0.3, -0.12, -0.05, 0, 0.05, 0.15, 0.3, 0.6, 1];
const at = (text) => new Date(text).getTime();

describe('the look of a sky', () => {
  it('knows the kind of every code', () => {
    for (const [kind, code] of Object.entries(CODES)) expect(skyKind(code)).toBe(kind);
    expect(skyKind(1)).toBe('partly');
    expect(skyKind(80)).toBe('rain');
    expect(skyKind(86)).toBe('snow');
    expect(skyKind(99)).toBe('thunder');
  });

  it('follows the sun of the place', () => {
    const times = { sunrise: at('2026-12-24T06:52:00+05:45'), sunset: at('2026-12-24T17:15:00+05:45') };
    const height = (clock) => sunHeight(times, true, at(`2026-12-24T${clock}:00+05:45`));
    expect(height('12:03')).toBeCloseTo(1, 2);
    expect(height('06:52')).toBeCloseTo(0, 5);
    expect(height('17:15')).toBeCloseTo(0, 2);
    expect(height('16:45')).toBeGreaterThan(0.1);
    expect(height('16:45')).toBeLessThan(0.25);
    expect(height('17:45')).toBeCloseTo(-0.2, 2);
    expect(height('23:00')).toBe(-1);
    expect(height('06:00')).toBeGreaterThan(-0.5);
  });

  it('works for a place whose day crosses midnight here', () => {
    // New York seen from Kathmandu: sunset is at 3:30 here, sunrise at 18:00.
    const times = { sunrise: at('2026-12-24T18:00:00+05:45'), sunset: at('2026-12-24T03:20:00+05:45') };
    expect(sunHeight(times, true, at('2026-12-24T22:40:00+05:45'))).toBeCloseTo(1, 1);
    expect(sunHeight(times, true, at('2026-12-24T12:00:00+05:45'))).toBe(-1);
  });

  it('only knows day and night without the times of the sun', () => {
    expect(sunHeight(null, true)).toBeGreaterThan(0);
    expect(sunHeight(null, false)).toBeLessThan(0);
  });

  it('knows the moon', () => {
    expect(moonPhase(at('2024-12-15T09:02:00Z'))).toBeCloseTo(0.5, 1); // full
    expect(Math.min(moonPhase(at('2024-12-30T22:27:00Z')), 1 - moonPhase(at('2024-12-30T22:27:00Z')))).toBeLessThan(0.03); // new
  });

  it('has colors in every hour, and rain only in rain', () => {
    for (const [kind, code] of Object.entries(CODES)) {
      for (const height of HEIGHTS) {
        const look = skyLook({ code, height, gust: 30 });
        for (const color of [look.zenith, look.horizon, look.ridge, look.light]) {
          expect(color.every((v) => v >= 0 && v <= 1.2)).toBe(true);
        }
        expect(look.rain > 0).toBe(['drizzle', 'rain', 'thunder'].includes(kind));
        expect(look.snow > 0).toBe(kind === 'snow');
        expect(look.storm > 0).toBe(kind === 'thunder');
      }
    }
  });

  it('hurries with the wind', () => {
    const wind = (gust) => skyLook({ code: 63, height: 1, gust }).wind;
    expect(wind(0)).toBeGreaterThan(0);
    expect(wind(60)).toBeGreaterThan(wind(10));
    expect(wind(300)).toBe(1);
  });

  // The gradient is all there is without WebGL: white and quiet words (70% white)
  // have to be readable on all of it.
  it('is dark enough for the words', () => {
    for (const code of Object.values(CODES)) {
      for (const height of HEIGHTS) {
        const stops = [...backdrop(skyLook({ code, height })).matchAll(/rgb\((\d+) (\d+) (\d+)\)/g)]
          .map(([, ...rgb]) => rgb.map(Number));
        expect(stops).toHaveLength(4);
        for (const ground of stops) {
          const quiet = ground.map((v) => v + (255 - v) * 0.7);
          expect(contrast(luminance(quiet), luminance(ground))).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('stays readable as a relief in the color of a card, in every palette and every retro color', () => {
    const bytes = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
    const cards = [
      ...PALETTES.flatMap(({ id, light, dark }) => [light, dark].map((t) => [id, t.surface, t.ink, t.muted, t.ground])),
      ...RETRO_COLORS.map(({ id, hex }) => [id, hex, inksOn(hex).ink, inksOn(hex).muted]),
    ];
    for (const [id, fill, ink, quiet, page] of cards) {
      const own = contrast(luminance(bytes(quiet)), luminance(bytes(fill)));
      const { open, lift, ...behind } = skyTint({ fill, ink, quiet, page });
      expect(lift).toBeLessThan(0.3);
      expect(open).toMatchObject({ dark: expect.any(Array), light: expect.any(Array) });
      for (const [name, color] of Object.entries(behind)) {
        const reads = contrast(luminance(bytes(quiet)), luminance(color.map((v) => Math.round(v * 255))));
        expect(reads, `${id} ${name}`).toBeGreaterThanOrEqual(Math.min(4.5, own) - 0.01);
      }
    }
  });
});

describe('Sky', () => {
  const engine = () => ({ show: vi.fn(), resize: vi.fn(), play: vi.fn(), close: vi.fn() });
  const LINES = [[90, 19, 41], [120, 43, 65]];
  const sky = (props) => <Sky code={63} height={0.5} gust={10} lines={LINES} {...props} />;

  it('shows the gradient at once and keeps it where nothing can be drawn', async () => {
    openSky.mockReturnValue(null);
    const { container } = render(sky());
    const box = container.querySelector('.wthr__sky');
    expect(box.getAttribute('aria-hidden')).toBe('true');
    expect(box.style.backgroundImage).toContain('linear-gradient');
    await waitFor(() => expect(openSky).toHaveBeenCalledTimes(1));
    expect(container.querySelector('canvas')).toBeNull();
  });

  it('draws, follows the weather and gives everything back', async () => {
    const drawing = engine();
    openSky.mockReturnValue(drawing);
    const { container, rerender, unmount } = render(sky());
    await waitFor(() => expect(container.querySelector('canvas')).not.toBeNull());
    expect(drawing.show.mock.lastCall[0].kind).toBe('rain');
    expect(drawing.show.mock.lastCall[1]).toEqual({ lines: LINES, tint: undefined });
    expect(drawing.play).toHaveBeenLastCalledWith(true);
    rerender(sky({ code: 73 }));
    expect(drawing.show.mock.lastCall[0].kind).toBe('snow');
    unmount();
    expect(drawing.close).toHaveBeenCalledTimes(1);
  });

  it('is a still picture under reduced motion', async () => {
    vi.stubGlobal('matchMedia', (query) => ({ matches: query.includes('reduce') }));
    openSky.mockReturnValue(engine());
    render(sky());
    await waitFor(() => expect(openSky).toHaveBeenCalled());
    expect(openSky.mock.lastCall[1].still).toBe(true);
  });

  it('goes back to the gradient when the graphics are taken away, then draws again', async () => {
    openSky.mockImplementation(engine);
    const { container } = render(sky());
    await waitFor(() => expect(container.querySelector('canvas')).not.toBeNull());
    container.querySelector('canvas').dispatchEvent(new Event('webglcontextlost'));
    expect(container.querySelector('canvas')).toBeNull();
    await waitFor(() => expect(container.querySelector('canvas')).not.toBeNull(), { timeout: 2000 });
    expect(openSky).toHaveBeenCalledTimes(2);
  });
});
