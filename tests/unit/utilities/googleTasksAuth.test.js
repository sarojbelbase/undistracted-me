/** A Tasks list loaded on its own never signs in or drops the shared token. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const auth = vi.hoisted(() => ({
  getGoogleAuthToken: vi.fn(async () => 'token'),
  getGoogleTokenState: vi.fn(async () => ({ token: 'renewed' })),
}));
vi.mock('../../../app/utilities/googleAuth', () => auth);
vi.mock('../../../app/utilities/telemetry', () => ({ track: vi.fn(), TELEMETRY_EVENTS: {} }));

const { fetchGoogleTasks, addGoogleTask } = await import('../../../app/utilities/googleTasks');

const reply = (status, body = {}) => ({ ok: status < 400, status, json: async () => body });
let saved;

beforeEach(() => {
  saved = {};
  vi.stubGlobal('chrome', {
    storage: {
      session: {
        get: async (key) => (key in saved ? { [key]: saved[key] } : {}),
        set: async (values) => { Object.assign(saved, values); },
        remove: async (key) => { delete saved[key]; },
      },
    },
  });
  auth.getGoogleAuthToken.mockClear();
  auth.getGoogleTokenState.mockClear();
});

afterEach(() => vi.unstubAllGlobals());

describe('Google Tasks', () => {
  it('leaves the token alone when a load is refused', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(403)));
    await expect(fetchGoogleTasks()).resolves.toEqual([]);
    expect(auth.getGoogleTokenState).not.toHaveBeenCalled();
    expect(saved).toEqual({});
  });

  it('renews an expired token once', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(reply(401)).mockResolvedValue(reply(200, { id: 't', title: 'x' }));
    vi.stubGlobal('fetch', fetchMock);
    await addGoogleTask('x');
    expect(auth.getGoogleTokenState).toHaveBeenCalledWith({ renew: true });
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer renewed');
    fetchMock.mockReset().mockResolvedValue(reply(401));
    await expect(addGoogleTask('x')).rejects.toThrow('401');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reuses a complete list until something is written', async () => {
    const fetchMock = vi.fn(async (url, options) => {
      if (options?.method === 'POST') return reply(200, { id: 'n', title: 'new' });
      return reply(200, url.includes('/users/@me/lists') ? { items: [{ id: 'l' }] } : { items: [{ id: 't', title: 'a' }] });
    });
    vi.stubGlobal('fetch', fetchMock);

    await fetchGoogleTasks();
    expect(await fetchGoogleTasks()).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await addGoogleTask('new');
    await fetchGoogleTasks();
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
});
