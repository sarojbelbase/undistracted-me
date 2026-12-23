/** The colour of an icon is read once, then remembered. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { extractColorFromUrl } from '../../../app/utilities/favicon';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('extractColorFromUrl', () => {
  it('draws each icon once', () => {
    let drawn = 0;
    vi.stubGlobal('Image', class {
      set src(_url) { drawn += 1; this.onload(); }
    });
    const red = new Uint8ClampedArray(64 * 64 * 4);
    for (let i = 0; i < red.length; i += 4) red.set([200, 30, 30, 255], i);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: () => {},
      getImageData: () => ({ data: red }),
    });
    const onColor = vi.fn();

    extractColorFromUrl('https://icons.example/a.png', onColor);
    extractColorFromUrl('https://icons.example/a.png', onColor);

    expect(drawn).toBe(1);
    expect(onColor).toHaveBeenNthCalledWith(2, 'rgb(200,30,30)');
  });
});
