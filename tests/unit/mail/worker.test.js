/** The service worker: the 30 minute round, without settings it can read. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadWorker, settle } from '../bg/chromeMock';
import { HOUR, browser, parked, stubNetwork, tokens } from './helpers';

const record = { messages: 0, threads: 0, at: 1, state: 'ok', scope: 'inbox' };

async function start(local) {
  const mock = await browser({ local });
  // A worker has no localStorage.
  vi.stubGlobal('localStorage', undefined);
  await loadWorker(mock);
  return mock;
}

afterEach(() => vi.unstubAllGlobals());

describe('the worker', () => {
  it('counts the profile in use and the parked ones, writing no sign-in', async () => {
    const mine = tokens('me', Date.now() - HOUR);
    const mock = await start({
      google_tokens: mine, um_mail_unread: { home: record }, 'um_ws:w': parked('ravi', 'all'),
    });
    stubNetwork({ gmail: (token) => (token === 'at-ravi' ? 5 : 2) });
    mock.fireAlarm('UM_PREFETCH');
    await vi.waitFor(() => expect(mock.local.um_mail_unread).toMatchObject({ home: { threads: 2 }, w: { threads: 5 } }));
    expect(mock.local.google_tokens).toEqual(mine);
  });

  it('leaves the profile in use alone when it has no count stored', async () => {
    const mock = await start({});
    const fetch = stubNetwork();
    mock.fireAlarm('UM_PREFETCH');
    await settle(40);
    expect(fetch.mock.calls.filter(([url]) => String(url).includes('gmail'))).toEqual([]);
  });

  it('counts the parked ones when a page asks, and starts the round', async () => {
    const mock = await start({ 'um_ws:w': parked('ravi', 'inbox') });
    stubNetwork({ gmail: () => 1 });
    await mock.message({ type: 'MAIL_REFRESH_PARKED' });
    await vi.waitFor(() => expect(mock.local.um_mail_unread?.w.threads).toBe(1));
    await settle();
    expect(mock.alarms.get('UM_PREFETCH')?.periodInMinutes).toBe(30);
  });
});
