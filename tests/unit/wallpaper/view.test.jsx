// What is painted while a photo is on its way, and when it does not arrive.
import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let arrive;
vi.mock('../../../app/utilities/wallpaperFile', () => ({
  openWallpaper: () => ({ ready: new Promise((resolve) => { arrive = resolve; }), close() {} }),
  retryWallpaper: () => {},
}));
const { Wallpaper } = await import('../../../app/components/wallpaper/Wallpaper');
const { WallpaperStatus } = await import('../../../app/components/wallpaper/WallpaperStatus');
const { useSettingsStore } = await import('../../../app/store');
const { useWallpaperStore } = await import('../../../app/store/useWallpaperStore');
const { default: bgImage } = await import('../../../app/assets/img/bg.webp');

const URL_A = 'https://media.undistracted.me/backgrounds/1.jpg';
const THUMB = 'https://media.undistracted.me/backgrounds/thumbs/1.webp';
const bg = { solidBg: 'rgb(1, 2, 3)', focusSolidBg: 'rgb(4, 5, 6)', orbPageBg: '#000', bgOrbRgb: null };
const show = (view) => render(<Wallpaper view={view} bg={bg} isDark />);
const say = (load) => act(() => useWallpaperStore.getState().setLoad(URL_A, load));
const painted = () => document.querySelector('.um-wallpaper').innerHTML;

beforeEach(() => {
  useWallpaperStore.setState({ loads: {}, shown: null });
  useSettingsStore.setState({ cardStyle: 'paper', canvasBg: { type: 'photo', url: URL_A, photoId: '1', thumb: THUMB }, focusBg: { type: 'same' } });
  localStorage.setItem('um_photo_looks', JSON.stringify({ [URL_A]: { src: 'data:image/webp;base64,AA', low: 0, high: 1 } }));
});
afterEach(() => { cleanup(); localStorage.clear(); });

describe.each(['canvas', 'focus'])('%s, while the photo is on its way', (view) => {
  it('paints the plain ground, with no small or blurred stand-in', () => {
    show(view);
    expect(painted()).not.toContain('url(');
    expect(painted()).toContain(view === 'focus' ? 'rgb(4, 5, 6)' : 'rgb(1, 2, 3)');
  });
});

describe('when the photo does not arrive', () => {
  it('shows the bundled picture in Focus Mode, also while trying again', () => {
    show('focus');
    say({ phase: 'failed', offline: false });
    expect(painted()).toContain(bgImage);
    expect(useWallpaperStore.getState().shown).toMatchObject({ src: bgImage });
    say({ phase: 'downloading', progress: 10 });
    expect(painted()).toContain(bgImage);
  });

  it('keeps the bundled picture under the photo until the photo covers it', async () => {
    show('focus');
    say({ phase: 'failed', offline: false });
    say({ phase: 'downloading', progress: 10 });
    await act(async () => { arrive('blob:photo'); });
    say(null);
    const photo = () => document.querySelector('img.um-wallpaper__layer');
    await vi.waitFor(() => expect(photo().style.opacity).toBe('1'));
    expect(painted()).toContain(bgImage);
    expect(useWallpaperStore.getState().shown).toMatchObject({ src: 'blob:photo' });
    fireEvent.transitionEnd(photo());
    expect(painted()).not.toContain(bgImage);
  });

  it('shows the bundled picture when the photo fails over the plain ground of Retro', () => {
    useSettingsStore.setState({ canvasBg: { type: 'solid' }, focusBg: { type: 'same' }, cardStyle: 'retro' });
    show('focus');
    act(() => useSettingsStore.setState({ focusBg: { type: 'photo', url: URL_A } }));
    say({ phase: 'failed', offline: false });
    expect(painted()).toContain(bgImage);
    act(() => useSettingsStore.setState({ focusBg: { type: 'same' } }));
    expect(painted()).not.toContain(bgImage);
  });

  it('shows the bundled picture when a second pick fails while the first still loads', () => {
    const URL_B = 'https://media.undistracted.me/backgrounds/2.jpg';
    show('focus');
    say({ phase: 'downloading', progress: 10 });
    act(() => useSettingsStore.setState({ focusBg: { type: 'photo', url: URL_B } }));
    act(() => useWallpaperStore.getState().setLoad(URL_B, { phase: 'failed', offline: false }));
    expect(painted()).toContain(bgImage);
  });

  it('keeps the plain ground behind the widgets', () => {
    show('canvas');
    say({ phase: 'failed', offline: false });
    expect(painted()).not.toContain('url(');
  });
});

describe('the failed pill', () => {
  it('can be closed and comes back after another failed try', () => {
    const view = render(<WallpaperStatus url={URL_A} load={{ phase: 'failed', offline: false }} view="canvas" />);
    fireEvent.click(view.getByRole('button', { name: 'Close' }));
    expect(view.queryByRole('status')).toBeNull();
    view.rerender(<WallpaperStatus url={URL_A} load={{ phase: 'downloading', progress: 0 }} view="canvas" />);
    view.rerender(<WallpaperStatus url={URL_A} load={{ phase: 'failed', offline: false }} view="canvas" />);
    expect(view.queryByRole('status')).not.toBeNull();
  });
});

describe('the website policy', () => {
  it('lets a downloaded photo be shown, which is a blob: address', () => {
    const csp = readFileSync('_headers', 'utf8').match(/img-src [^;]+/)[0];
    expect(csp.split(' ')).toContain('blob:');
  });
});
