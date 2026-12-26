/** The one call to Gmail and what its failures are called. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchUnread, inboxUrl } from '../../../app/mail/gmail';
import { stubNetwork } from './helpers';

const code = (gmail) => {
  stubNetwork({ gmail });
  return fetchUnread('t', 'inbox').then(() => 'ok', (err) => err.code);
};

afterEach(() => {
  globalThis.dispatchEvent(new Event('online'));
  vi.unstubAllGlobals();
});

describe('fetchUnread', () => {
  it.each([['inbox', 'INBOX'], ['all', 'UNREAD']])('asks for the %s label and two numbers only', async (scope, label) => {
    const fetch = stubNetwork({ gmail: () => 4 });
    expect(await fetchUnread('t', scope)).toEqual({ messages: 5, threads: 4 });
    expect(String(fetch.mock.calls[0][0])).toBe(
      `https://gmail.googleapis.com/gmail/v1/users/me/labels/${label}?fields=messagesUnread,threadsUnread`,
    );
    expect(fetch.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer t' });
  });

  it.each([
    [401, 'signed_out'],
    [403, 'no_permission'],
    [429, 'failed'],
    [500, 'failed'],
    [404, 'failed'],
  ])('%s is %s', async (status, expected) => {
    expect(await code(() => status)).toBe(expected);
  });

  it.each([
    [{ error: { errors: [{ reason: 'accessNotConfigured' }] } }, 'failed'],
    [{ error: { details: [{ reason: 'SERVICE_DISABLED' }] } }, 'failed'],
    [{ error: { errors: [{ reason: 'userRateLimitExceeded' }] } }, 'failed'],
    [{ error: { errors: [{ reason: 'insufficientPermissions' }] } }, 'no_permission'],
  ])('a 403 saying %j is %s', async (body, expected) => {
    expect(await code(() => [403, body])).toBe(expected);
  });

  it('is offline without internet and sends nothing', async () => {
    globalThis.dispatchEvent(new Event('offline'));
    const fetch = stubNetwork();
    await expect(fetchUnread('t', 'inbox')).rejects.toMatchObject({ code: 'offline' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('is failed when nothing answers', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(fetchUnread('t', 'inbox')).rejects.toMatchObject({ code: 'failed' });
  });
});

describe('inboxUrl', () => {
  it('names the account', () => {
    expect(inboxUrl('asha+x@example.com')).toBe('https://mail.google.com/mail/?authuser=asha%2Bx%40example.com');
    expect(inboxUrl(undefined)).toBe('https://mail.google.com/mail/');
  });
});
