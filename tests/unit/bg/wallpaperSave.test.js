// The worker finishes a background photo that a closing tab hands over.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createChromeMock, loadWorker } from './chromeMock.js';

const saveRaw = vi.fn(async () => {});
vi.mock('../../../app/utilities/wallpaperCache.js', () => ({ saveRaw }));

afterEach(() => saveRaw.mockClear());

const URL_A = 'https://media.undistracted.me/backgrounds/1.jpg';

describe('wallpaper-save', () => {
  it('is taken from our own pages only', async () => {
    const { chrome } = await loadWorker(createChromeMock());
    const send = (sender) => chrome.runtime.onMessage.dispatch({ type: 'wallpaper-save', url: URL_A }, sender, () => {});
    send({ id: chrome.runtime.id, url: 'https://evil.test/' });
    send({ id: 'someone-else', url: chrome.runtime.getURL('entries/index.html') });
    expect(saveRaw).not.toHaveBeenCalled();
    send({ id: chrome.runtime.id, url: chrome.runtime.getURL('entries/index.html') });
    expect(saveRaw).toHaveBeenCalledWith(URL_A);
  });
});
