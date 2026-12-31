/**
 * iPadOS and iOS ignore `background-attachment: fixed`: with it a glass card
 * drew the whole wallpaper inside itself. There the card gets the color alone.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { glassVars } from '../../../app/components/wallpaper/glass';

afterEach(() => vi.unstubAllGlobals());

const on = { view: 'canvas', isDark: true, solid: '#222', page: '#111' };
const photo = () => glassVars({ kind: 'photo', src: 'blob:p' }, null, on);
const device = (userAgent, maxTouchPoints) => vi.stubGlobal('navigator', { userAgent, maxTouchPoints });

describe('glass on an Apple touch device', () => {
  it.each([
    ['an iPad that says it is a Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', 5],
    ['an iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5],
  ])('puts no picture in the cards of %s', (_name, ua, touches) => {
    device(ua, touches);
    const vars = photo();
    expect(vars.pic).not.toContain('url(');
    expect(vars.bar).not.toContain('url(');
    expect(vars.src).toBe('none');
    expect(vars.pic).toContain('rgb(30 30 34 /');
    expect(vars.bar).toContain('#222');
  });

  it('keeps the frosted picture on a Mac with a mouse', () => {
    device('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/130', 0);
    expect(photo().pic).toContain('url("blob:p")');
  });
});
