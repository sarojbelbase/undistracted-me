/** Reading the counts again, in the page, for parked profiles and when they go. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  forgetMail, readCounts, refreshMail, refreshParkedMail,
} from '../../../app/mail/counts';
import { useMailStore } from '../../../app/mail/useMailStore';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore';
import { isDeviceKey } from '../../../app/profiles/keys';
import { useGoogleAccountStore } from '../../../app/store/useGoogleAccountStore';
import { useSettingsStore } from '../../../app/store/useSettingsStore';
import { HOUR, WORK, browser, parked, stubNetwork, tokens } from './helpers';

const on = (scope = 'inbox') => useSettingsStore.setState({ mailUnread: scope });
const record = (over = {}) => ({ messages: 1, threads: 1, at: Date.now(), state: 'ok', scope: 'inbox', ...over });
const counted = async (id) => (await readCounts())[id];

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  on('off');
});
afterEach(() => {
  globalThis.dispatchEvent(new Event('online'));
  vi.unstubAllGlobals();
});

it('is a key of the browser, not of a profile', () => {
  expect(isDeviceKey('um_mail_unread')).toBe(true);
});

describe('the profile in use', () => {
  it('keeps two numbers and nothing about the account', async () => {
    const mock = await browser();
    stubNetwork({ gmail: () => 3 });
    on();
    await refreshMail();
    expect(mock.local.um_mail_unread).toEqual({
      home: { messages: 4, threads: 3, state: 'ok', scope: 'inbox', at: expect.any(Number) },
    });
  });

  it('does nothing while off', async () => {
    const mock = await browser();
    const fetch = stubNetwork();
    await refreshMail();
    expect(fetch).not.toHaveBeenCalled();
    expect(mock.local.um_mail_unread).toBeUndefined();
  });

  it('does nothing offline', async () => {
    await browser();
    const fetch = stubNetwork();
    on();
    globalThis.dispatchEvent(new Event('offline'));
    await refreshMail();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('leaves a young count alone, unless it counted something else', async () => {
    await browser({ local: { um_mail_unread: { home: record() } } });
    const fetch = stubNetwork();
    on();
    await refreshMail();
    expect(fetch).not.toHaveBeenCalled();
    await refreshMail({ maxAge: 0 });
    on('all');
    await refreshMail();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect((await counted('home')).scope).toBe('all');
  });

  it('renews the token once after a 401', async () => {
    const mock = await browser();
    const fetch = stubNetwork({ gmail: (token) => (token === 'at-me' ? 401 : 7) });
    on();
    await refreshMail();
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(mock.local.google_tokens.access_token).toBe('at-new');
    expect((await counted('home')).threads).toBe(7);
  });

  it('is signed out when the new token is refused too', async () => {
    await browser();
    const fetch = stubNetwork({ gmail: () => 401 });
    on();
    await refreshMail();
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(await counted('home')).toMatchObject({ state: 'signed_out', threads: 0 });
  });

  it('keeps the last count when Gmail fails', async () => {
    const before = record({ at: 1, threads: 5 });
    await browser({ local: { um_mail_unread: { home: before } } });
    stubNetwork({ gmail: () => 500 });
    on();
    expect(await refreshMail()).toMatchObject({ error: 'failed' });
    expect(await counted('home')).toEqual(before);
  });

  it.each([
    ['the profile is switched', async (mock) => {
      await mock.chrome.storage.local.set({ google_tokens: tokens('ravi') });
      await mock.chrome.storage.local.set({ um_profiles: { ...mock.local.um_profiles, activeId: 'w' } });
    }],
    ['the person signs out', (mock) => mock.chrome.storage.local.remove('google_tokens')],
    ['it is turned off', () => on('off')],
  ])('writes nothing when %s while the request runs', async (_name, happen) => {
    const mock = await browser();
    stubNetwork({ gmail: async () => { await happen(mock); return 9; } });
    on();
    await refreshMail();
    expect(mock.local.um_mail_unread).toBeUndefined();
  });

  it('counts in memory on a website', async () => {
    localStorage.clear();
    sessionStorage.setItem('google_tokens', JSON.stringify(tokens('me')));
    stubNetwork({ gmail: () => 6 });
    on();
    await refreshMail();
    expect((await counted('home')).threads).toBe(6);
    expect(JSON.stringify(localStorage.getItem('um_mail_unread'))).toBe('null');
    await refreshParkedMail();
    await forgetMail('home');
    expect(await readCounts()).toEqual({});
  });
});

describe('parked profiles', () => {
  const key = 'um_ws:w';

  it('counts one without writing into its setup', async () => {
    const before = parked('ravi', 'all', Date.now() - HOUR);
    const mock = await browser({ local: { [key]: before } });
    const fetch = stubNetwork({ gmail: () => 2 });
    await refreshParkedMail({ maxAge: 0 });
    expect(await counted('w')).toMatchObject({ threads: 2, scope: 'all', state: 'ok' });
    expect(mock.local[key]).toEqual(before);
    expect(mock.local.google_tokens).toEqual(expect.objectContaining({ access_token: 'at-me' }));
    expect(mock.session.um_mail_tokens).toEqual({ w: { token: 'at-new', expiresAt: expect.any(Number) } });
    // The next round uses the kept token: no second renewal.
    await refreshParkedMail({ maxAge: 0 });
    expect(fetch.mock.calls.filter(([url]) => String(url).includes('/token'))).toHaveLength(1);
  });

  it('uses the stored token while it is valid', async () => {
    const mock = await browser({ local: { [key]: parked('ravi', 'inbox') } });
    const fetch = stubNetwork();
    await refreshParkedMail();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer at-ravi');
    expect(mock.session.um_mail_tokens).toBeUndefined();
  });

  it('says quietly that a sign-in ended', async () => {
    await browser({ local: { [key]: parked('ravi', 'inbox', 1) } });
    const fetch = stubNetwork({ renew: () => [400, { error: 'invalid_grant' }] });
    await refreshParkedMail();
    expect(await counted('w')).toMatchObject({ state: 'signed_out', threads: 0 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('keeps out of one that has it off, and drops its old count', async () => {
    await browser({ local: { [key]: parked('ravi', 'off'), um_mail_unread: { w: record(), gone: record() } } });
    const fetch = stubNetwork();
    await refreshParkedMail();
    expect(fetch).not.toHaveBeenCalled();
    expect(await readCounts()).toEqual({});
  });

  it('writes nothing for a profile removed while the request runs', async () => {
    const mock = await browser({ local: { [key]: parked('ravi', 'inbox') } });
    stubNetwork({
      gmail: async () => {
        await mock.chrome.storage.local.set({ um_profiles: { ...mock.local.um_profiles, items: [] } });
        return 4;
      },
    });
    await refreshParkedMail();
    expect(await counted('w')).toBeUndefined();
  });
});

describe('when a count is deleted', () => {
  const both = { home: record(), w: record() };
  const start = async () => {
    const mock = await browser({ local: { um_mail_unread: both, 'um_ws:w': parked('ravi', 'inbox') } });
    await useProfilesStore.getState().load();
    return mock;
  };

  it('on turning it off', async () => {
    const mock = await start();
    on();
    await useMailStore.getState().turnOff();
    expect(useSettingsStore.getState().mailUnread).toBe('off');
    expect(Object.keys(mock.local.um_mail_unread)).toEqual(['w']);
  });

  it('on signing out', async () => {
    const mock = await start();
    useGoogleAccountStore.getState().disconnect();
    await vi.waitFor(() => expect(Object.keys(mock.local.um_mail_unread)).toEqual(['w']));
  });

  it('on removing a profile', async () => {
    const mock = await start();
    await useProfilesStore.getState().remove(WORK.id);
    expect(Object.keys(mock.local.um_mail_unread)).toEqual(['home']);
  });
});

it('writes nothing while a profile switch is half way', async () => {
  const mock = await browser();
  stubNetwork();
  on();
  localStorage.setItem('um_ws_journal', '{"id":"1","from":"home","to":"w"}');
  await refreshMail();
  expect(mock.local.um_mail_unread).toBeUndefined();
});
