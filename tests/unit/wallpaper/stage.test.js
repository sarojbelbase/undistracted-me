// What is on screen while the background changes: never nothing, never more than
// two layers, and the last choice wins.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const files = [];
vi.mock('../../../app/utilities/wallpaperFile', () => ({
  openWallpaper: (url) => {
    const file = { url, close: vi.fn() };
    file.ready = new Promise((resolve) => { file.arrive = () => { resolve(`blob:${url}`); return file.ready; }; });
    files.push(file);
    return file;
  },
}));
const { createStage } = await import('../../../app/components/wallpaper/stage');

const photo = (url) => ({ kind: 'image', url });
const SOLID = { kind: 'solid' };
const names = (layers) => layers.map((l) => `${l.url ?? l.kind}${l.kind === 'preview' ? '~' : ''}${l.on ? '' : ' (hidden)'}`);

let layers;
const start = (scene, ms = 500) => {
  const stage = createStage(scene, (next) => {
    layers = next;
    expect(next.length).toBeLessThanOrEqual(2);
    expect(next[0].on).toBe(true); // there is always something to see
  }, () => ms);
  stage.want(scene);
  return stage;
};
const appear = (stage) => stage.painted(layers.at(-1).id);
const finish = (stage) => stage.faded(layers.at(-1).id);

beforeEach(() => {
  vi.useFakeTimers();
  files.length = 0;
  layers = null;
});
afterEach(() => vi.useRealTimers());

describe('the stage', () => {
  it('keeps the old background until the photo is there, then fades and takes the old one away', async () => {
    const stage = start(SOLID);
    stage.want(photo('a'));
    expect(layers).toBeNull(); // nothing on screen has changed
    await files[0].arrive();
    expect(names(layers)).toEqual(['solid', 'a (hidden)']);
    appear(stage);
    expect(names(layers)).toEqual(['solid', 'a']);
    finish(stage);
    expect(names(layers)).toEqual(['a']);
  });

  it('starts with a stand-in for the photo', async () => {
    const stage = start(photo('a'));
    await files[0].arrive();
    expect(names(layers)).toEqual(['a~', 'a (hidden)']);
    appear(stage);
    finish(stage);
    expect(names(layers)).toEqual(['a']);
  });

  it('does not carry the list thumbnail into the first paint', () => {
    start({ ...photo('a'), thumb: 'https://x/t.jpg' }).want(SOLID, { cut: true });
    const stage = start(photo('a'));
    stage.want({ ...photo('b'), thumb: 'https://x/t.jpg' }, { cut: true });
    expect(layers).toEqual([expect.not.objectContaining({ thumb: expect.anything() })]);
  });

  it('shows the last of several quick picks and stops the others', async () => {
    const stage = start(SOLID);
    for (const url of ['a', 'b', 'c']) stage.want(photo(url));
    expect(files.map((f) => f.close.mock.calls.length)).toEqual([1, 1, 0]);
    await Promise.all(files.map((f) => f.arrive()));
    expect(names(layers)).toEqual(['solid', 'c (hidden)']);
  });

  it('waits for the end of a fade before the next one, and gives files back', async () => {
    const stage = start(SOLID);
    stage.want(photo('a'));
    await files[0].arrive();
    appear(stage);
    stage.want(photo('b'));
    await files[1].arrive();
    expect(names(layers)).toEqual(['solid', 'a']);
    finish(stage);
    expect(names(layers)).toEqual(['a', 'b (hidden)']);
    expect(files[0].close).not.toHaveBeenCalled();
    appear(stage);
    finish(stage);
    expect(names(layers)).toEqual(['b']);
    expect(files[0].close).toHaveBeenCalledOnce();
    expect(files[1].close).not.toHaveBeenCalled();
  });

  it('changes nothing when you go back to what is on screen', async () => {
    const stage = start(SOLID);
    stage.want(photo('a'));
    stage.want(SOLID);
    await files[0].arrive();
    expect(layers).toBeNull();
    expect(files[0].close).toHaveBeenCalledOnce();
  });

  it('opens another view at once, without a fade from the one before', () => {
    const stage = start(SOLID);
    stage.want(photo('a'), { cut: true });
    expect(names(layers)).toEqual(['a~']);
  });

  it('keeps the same photo when the view changes', async () => {
    const stage = start(photo('a'));
    await files[0].arrive();
    appear(stage);
    finish(stage);
    const before = layers;
    stage.want(photo('a'), { cut: true });
    expect(layers).toBe(before);
    expect(files).toHaveLength(1);
  });

  it('ends a fade nobody reported, and ends at once without motion', async () => {
    const stage = start(SOLID);
    stage.want(photo('a'));
    await files[0].arrive();
    appear(stage);
    vi.advanceTimersByTime(600); // a busy page may still be fading
    expect(names(layers)).toEqual(['solid', 'a']);
    vi.advanceTimersByTime(1000);
    expect(names(layers)).toEqual(['a']);

    const calm = start(SOLID, 0);
    calm.want({ kind: 'orb' });
    appear(calm);
    vi.advanceTimersByTime(0);
    expect(names(layers)).toEqual(['orb']);
  });

  it('gives everything back when it goes', async () => {
    const stage = start(photo('a'));
    await files[0].arrive();
    stage.want(photo('b'));
    stage.dispose();
    expect(files.map((f) => f.close.mock.calls.length)).toEqual([1, 1]);
  });
});
