// @vitest-environment node
/** The service worker (no window) reads the saved library when it first needs it. */
import { describe, it, expect, vi, afterEach } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

describe('pocket store in the service worker', () => {
  it('reads nothing at start and the whole library on first use', async () => {
    const saved = { 'pocket:items': [{ id: 'a', kind: 'link', text: 'https://a.example' }], 'pocket:folders': [] };
    const get = vi.fn((_keys, done) => done(saved));
    const listeners = [];
    vi.stubGlobal('chrome', {
      storage: { local: { get, set: vi.fn() }, onChanged: { addListener: (fn) => listeners.push(fn) } },
    });
    vi.resetModules();
    const store = await import('../../../app/widgets/pocket/pocketStore.js');

    expect(get).not.toHaveBeenCalled();
    // A change seen before the first read must not pass for the whole library.
    listeners.forEach((fn) => fn({ 'pocket:folders': { newValue: [] } }, 'local'));
    expect(store.getSnapshot().hydrated).toBeFalsy();

    await store.whenHydrated();
    await store.whenHydrated();
    expect(get).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot().items).toHaveLength(1);
  });
});
