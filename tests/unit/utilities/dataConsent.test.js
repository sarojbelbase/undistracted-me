import { describe, it, expect, afterEach, vi } from 'vitest';
import { askDataConsent } from '../../../app/utilities/dataConsent';

const firefox = 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0';
const agent = (ua) => vi.spyOn(globalThis.navigator, 'userAgent', 'get').mockReturnValue(ua);

afterEach(() => {
  vi.restoreAllMocks();
  delete globalThis.chrome;
});

describe('askDataConsent', () => {
  it('has no question to ask outside Firefox', () => {
    globalThis.chrome = { permissions: { request: vi.fn() } };
    agent('Mozilla/5.0 Chrome/140.0');
    expect(askDataConsent('authenticationInfo')).toBe(true);
    expect(globalThis.chrome.permissions.request).not.toHaveBeenCalled();
  });

  it('asks Firefox at once and gives its answer', async () => {
    const request = vi.fn(async () => false);
    globalThis.chrome = { permissions: { request } };
    agent(firefox);
    const answer = askDataConsent('authenticationInfo');
    expect(request).toHaveBeenCalledWith({ data_collection: ['authenticationInfo'] });
    await expect(answer).resolves.toBe(false);
  });

  it('goes by the earlier answer when there is no click to ask on', async () => {
    globalThis.chrome = {
      permissions: {
        request: () => { throw new Error('may only be called from a user input handler'); },
        getAll: async () => ({ data_collection: ['authenticationInfo'] }),
      },
    };
    agent(firefox);
    await expect(askDataConsent('authenticationInfo')).resolves.toBe(true);
  });
});
