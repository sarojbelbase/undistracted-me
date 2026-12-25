/** Turning it on, the number a profile shows and keeping it fresh. */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMailStore, useMailSync, useUnread } from '../../../app/mail/useMailStore';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore';
import { useGoogleAccountStore } from '../../../app/store/useGoogleAccountStore';
import { useSettingsStore } from '../../../app/store/useSettingsStore';
import { askDataConsent } from '../../../app/utilities/dataConsent';
import { WORK, browser, parked, stubNetwork } from './helpers';

vi.mock('../../../app/utilities/dataConsent', () => ({ askDataConsent: vi.fn(() => true) }));

const mail = () => useMailStore.getState();
const setting = () => useSettingsStore.getState().mailUnread;
const realConnect = useGoogleAccountStore.getState().connect;
const connect = vi.fn(async () => {});
const record = (over = {}) => ({ messages: 1, threads: 1, at: Date.now(), state: 'ok', scope: 'inbox', ...over });

beforeEach(() => {
  localStorage.clear();
  connect.mockReset();
  useSettingsStore.setState({ mailUnread: 'off' });
  useMailStore.setState({ counts: {}, busy: false, error: null });
  useGoogleAccountStore.setState({ connect, error: null, other: null });
});
afterEach(() => {
  cleanup();
  globalThis.dispatchEvent(new Event('online'));
  useGoogleAccountStore.setState({ connect: realConnect });
  vi.unstubAllGlobals();
});

describe('turning it on', () => {
  it('shows no Google page when the permission is there', async () => {
    const mock = await browser();
    stubNetwork({ gmail: () => 2 });
    expect(await mail().turnOn('inbox')).toBe(true);
    expect(connect).not.toHaveBeenCalled();
    expect(setting()).toBe('inbox');
    expect(mock.local.um_mail_unread.home.threads).toBe(2);
    expect(mail().counts.home.threads).toBe(2);
  });

  it('asks the browser while the click is fresh, before any count', async () => {
    await browser();
    const fetch = stubNetwork();
    const turning = mail().turnOn('inbox');
    expect(askDataConsent).toHaveBeenCalledWith('authenticationInfo');
    expect(fetch).not.toHaveBeenCalled();
    await turning;
  });

  it('asks Google when it is missing', async () => {
    await browser();
    let allowed = false;
    stubNetwork({ gmail: () => (allowed ? 3 : 403) });
    connect.mockImplementation(async () => { allowed = true; });
    expect(await mail().turnOn('all')).toBe(true);
    expect(connect).toHaveBeenCalledWith({ mail: true });
    expect(setting()).toBe('all');
  });

  it('stays off and says why when the box was unticked', async () => {
    const mock = await browser();
    stubNetwork({ gmail: () => 403 });
    expect(await mail().turnOn('inbox')).toBe(false);
    expect(setting()).toBe('off');
    expect(mail().error).toBe('no_permission');
    expect(mock.local.um_mail_unread).toBeUndefined();
  });

  it('stays off when the Google page is closed', async () => {
    await browser();
    stubNetwork({ gmail: () => 403 });
    connect.mockImplementation(async () => useGoogleAccountStore.setState({ error: 'canceled' }));
    expect(await mail().turnOn('inbox')).toBe(false);
    expect(setting()).toBe('off');
    expect(mail().error).toBe('canceled');
    expect(useGoogleAccountStore.getState().error).toBeNull();
  });

  it.each([['failed', 500], ['signed_out', null]])('stays off when %s', async (code, status) => {
    await browser({ live: status ? 'me' : null });
    stubNetwork({ gmail: () => status });
    expect(await mail().turnOn('inbox')).toBe(false);
    expect(setting()).toBe('off');
    expect(mail().error).toBe(code);
    expect(connect).not.toHaveBeenCalled();
  });

  it('keeps a changed choice while offline', async () => {
    await browser();
    useSettingsStore.setState({ mailUnread: 'inbox' });
    globalThis.dispatchEvent(new Event('offline'));
    stubNetwork();
    await mail().turnOn('all');
    expect(setting()).toBe('all');
    expect(mail().error).toBe('offline');
  });
});

describe('useUnread', () => {
  const unread = (id) => renderHook(() => useUnread(id)).result.current;

  it('is null while off, unknown, not ok or counted as something else', () => {
    useProfilesStore.setState({ activeId: 'home' });
    expect(unread('home')).toBeNull();
    useMailStore.setState({ counts: { home: record({ threads: 4 }) } });
    expect(unread('home')).toBeNull();
    act(() => useSettingsStore.setState({ mailUnread: 'all' }));
    expect(unread('home')).toBeNull();
    act(() => useSettingsStore.setState({ mailUnread: 'inbox' }));
    expect(unread('home')).toBe(4);
    useMailStore.setState({ counts: { home: record({ state: 'no_permission' }) } });
    expect(unread('home')).toBeNull();
  });

  it('shows a parked profile its own, whatever is set here', () => {
    useProfilesStore.setState({ activeId: 'home' });
    useMailStore.setState({ counts: { w: record({ threads: 8, scope: 'all' }) } });
    expect(unread('w')).toBe(8);
  });
});

describe('useMailSync', () => {
  const show = async () => {
    await useProfilesStore.getState().load();
    const hook = renderHook(() => useMailSync());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    return hook;
  };
  const sent = (mock) => mock.sent.filter((m) => m.type === 'MAIL_REFRESH_PARKED');

  it('reads nothing with one profile and off', async () => {
    const mock = await browser({ profiles: [] });
    await useProfilesStore.getState().load();
    await new Promise((resolve) => setTimeout(resolve, 100)); // the profile mirror reads once
    mock.chrome.storage.local.get.mockClear();
    mock.chrome.storage.session.get.mockClear();
    const fetch = stubNetwork();
    renderHook(() => useMailSync());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(mock.chrome.storage.local.get).not.toHaveBeenCalled();
    expect(mock.chrome.storage.session.get).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('counts on load and when the page is seen again after a while', async () => {
    const mock = await browser({ profiles: [] });
    useSettingsStore.setState({ mailUnread: 'inbox' });
    const fetch = stubNetwork();
    await show();
    await vi.waitFor(() => expect(mail().counts.home?.threads).toBe(2));
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetch).toHaveBeenCalledTimes(1);
    mock.local.um_mail_unread.home.at = 1;
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  });

  it('deletes the count when it is turned off elsewhere', async () => {
    const mock = await browser({ profiles: [] });
    useSettingsStore.setState({ mailUnread: 'inbox' });
    stubNetwork();
    await show();
    await vi.waitFor(() => expect(mock.local.um_mail_unread?.home).toBeTruthy());
    act(() => useSettingsStore.setState({ mailUnread: 'off' }));
    await vi.waitFor(() => expect(mock.local.um_mail_unread).toEqual({}));
  });

  it.each([[1, 1], [Date.now(), 0]])('asks the worker for parked counts only when old (at %s)', async (at, asked) => {
    const mock = await browser({ local: { um_mail_unread: { w: record({ at }) }, 'um_ws:w': parked('ravi', 'inbox') } });
    await show();
    await vi.waitFor(() => expect(mail().counts[WORK.id]).toBeTruthy());
    expect(sent(mock)).toHaveLength(asked);
  });
});
