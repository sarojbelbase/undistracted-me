/** The fill behind an icon: one that the icon can be seen on, read once per site. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { iconFill, inkOn, READ_SIZE as N } from '../../../app/utilities/iconFill';

const RED = [255, 0, 0];
const WHITE = [255, 255, 255];
const BLACK = [20, 20, 20];

/** An icon from a function of x and y that gives a color, or null for nothing there. */
const icon = (at) => {
  const data = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y += 1) {
    for (let x = 0; x < N; x += 1) {
      const c = at(x, y);
      if (c) data.set([...c, 255], (y * N + x) * 4);
    }
  }
  return data;
};
const inside = (x, y, r) => Math.hypot(x - N / 2 + 0.5, y - N / 2 + 0.5) < r;
const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const light = (hex) => { const [r, g, b] = rgb(hex); return (r * 0.299 + g * 0.587 + b * 0.114) / 255; };

describe('iconFill', () => {
  it('takes the background an icon paints to its edge', () => {
    expect(iconFill(icon((x, y) => (inside(x, y, 8) ? WHITE : BLACK)))).toBe('#141414');
    expect(iconFill(icon((x, y) => (inside(x, y, 8) ? [26, 115, 232] : WHITE)))).toBe('#ffffff');
  });

  it('sees a background with rounded corners', () => {
    const corner = (x, y) => (x < 4 || x > N - 5) && (y < 4 || y > N - 5);
    expect(iconFill(icon((x, y) => (corner(x, y) ? null : inside(x, y, 8) ? WHITE : RED)))).toBe('#ff0000');
  });

  it('takes the color of a shape with something drawn on it', () => {
    // A red bar with a white sign, nothing above and below it.
    const at = (x, y) => (y < 7 || y > 24 ? null : inside(x, y, 5) ? WHITE : RED);
    expect(iconFill(icon(at))).toBe('#ff0000');
  });

  it('never hides a logo of one color in its own color', () => {
    const dark = iconFill(icon((x, y) => (inside(x, y, 14) ? BLACK : null)));
    expect(light(dark)).toBeGreaterThan(0.85);
    const white = iconFill(icon((x, y) => (inside(x, y, 14) ? WHITE : null)));
    expect(light(white)).toBeLessThan(0.25);
  });

  it('gives a one-color logo a tint of its color', () => {
    const [r, g, b] = rgb(iconFill(icon((x, y) => (inside(x, y, 14) ? [203, 30, 37] : null))));
    expect(r).toBeGreaterThan(g + 10);
    expect(r).toBeGreaterThan(b + 10);
  });

  it('gives nothing for an empty icon', () => {
    expect(iconFill(icon(() => null))).toBeNull();
  });
});

describe('inkOn', () => {
  it('is dark on pale fills and white on deep ones', () => {
    expect(inkOn('#ffffff')).toBe('#111111');
    expect(inkOn('#f4b400')).toBe('#111111');
    expect(inkOn('#0a66c2')).toBe('#ffffff');
    expect(inkOn('#141414')).toBe('#ffffff');
  });
});

describe('readFill', () => {
  let data;
  let drawn;
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    drawn = 0;
    data = icon(() => [200, 30, 30]);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      clearRect: () => {},
      drawImage: () => { drawn += 1; },
      getImageData: () => ({ data }),
    });
  });
  afterEach(() => vi.restoreAllMocks());
  const load = () => import('../../../app/utilities/favicon');
  const saved = () => JSON.parse(localStorage.getItem('um_icon_colors'));

  it('reads a site once, whatever the page', async () => {
    const { readFill, knownFill } = await load();
    expect(knownFill('https://a.com')).toBeNull();
    const fill = readFill('https://a.com/one', {});
    expect(readFill('https://a.com/two', {})).toBe(fill);
    expect(knownFill('https://a.com')).toBe(fill);
    expect(drawn).toBe(1);
  });

  it('knows the fill in the next tab, before any icon loads', async () => {
    const first = await load();
    const fill = first.readFill('https://a.com', {});
    await vi.waitFor(() => expect(saved().fills).toEqual({ 'a.com': fill }));
    vi.resetModules();
    const next = await load();
    expect(next.knownFill('https://a.com/later')).toBe(fill);
    expect(drawn).toBe(1);
  });

  it('starts over from the colors of an older version', async () => {
    localStorage.setItem('um_icon_colors', JSON.stringify({ 'https://x/favicon?domain=a.com&sz=64': 'rgb(1,2,3)' }));
    const { knownFill, readFill } = await load();
    expect(knownFill('https://a.com')).toBeNull();
    readFill('https://a.com', {});
    await vi.waitFor(() => expect(Object.keys(saved().fills)).toEqual(['a.com']));
  });

  it('reads again after the icon is loaded again', async () => {
    const { readFill, forgetIcon, knownFill } = await load();
    readFill('https://a.com', {});
    forgetIcon('https://a.com');
    expect(knownFill('https://a.com')).toBeNull();
    readFill('https://a.com', {});
    expect(drawn).toBe(2);
  });

  it('gives null for an icon the browser does not let us read, and reads the next', async () => {
    const { readFill } = await load();
    HTMLCanvasElement.prototype.getContext.mockReturnValueOnce({
      clearRect: () => {}, drawImage: () => {}, getImageData: () => { throw new Error('tainted'); },
    });
    expect(readFill('https://other.com', {})).toBeNull();
    expect(readFill('https://a.com', {})).toMatch(/^#/);
  });
});
