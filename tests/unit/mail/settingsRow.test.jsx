/** The unread mail row in Settings > Profiles, in each of its states. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../app/utilities/googleAuth', async (original) => ({
  ...(await original()), isGoogleAuthAvailable: () => true,
}));

import { Profiles } from '../../../app/components/settings/Profiles';
import { useMailStore } from '../../../app/mail/useMailStore';
import { homeProfile } from '../../../app/profiles/registry';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore';
import { useGoogleAccountStore } from '../../../app/store/useGoogleAccountStore';
import { useSettingsStore } from '../../../app/store/useSettingsStore';
import { WORK } from './helpers';

const real = { ...useMailStore.getState() };
const turnOn = vi.fn();
const turnOff = vi.fn();

const show = async ({ mail = 'off', connected = true, state, busy = false, error = null, profiles = [homeProfile()] } = {}) => {
  useProfilesStore.setState({ profiles, activeId: 'home' });
  useGoogleAccountStore.setState({ connected, connecting: false, error: null });
  useSettingsStore.setState({ mailUnread: mail });
  const counts = state ? { home: { threads: 0, messages: 0, state, scope: mail, at: 1 } } : {};
  useMailStore.setState({ counts, busy, turnOn, turnOff, load: async () => {}, clearError: () => {} });
  await act(async () => { render(<Profiles />); });
  if (error) act(() => useMailStore.setState({ error }));
};
const row = () => document.querySelector('[data-setting="unread-mail"]');
const toggle = () => screen.getByRole('switch', { name: 'Unread mail' });
const button = (name) => screen.queryByRole('button', { name });
const goOffline = (off) => act(() => { window.dispatchEvent(new Event(off ? 'offline' : 'online')); });

beforeEach(() => {
  localStorage.clear();
  globalThis.chrome = { runtime: { id: 'test-ext' }, identity: { launchWebAuthFlow: () => {} } };
  turnOn.mockReset();
  turnOff.mockReset();
});
afterEach(() => {
  goOffline(false);
  cleanup();
  useMailStore.setState({ ...real }, true);
  delete globalThis.chrome;
});

describe('the unread mail row', () => {
  it('says what is shown and what Google calls the permission', async () => {
    await show();
    expect(row().textContent).toContain('never what is in them');
    expect(screen.getByText(/See and edit your email labels.*Only the number is read/)).toBeTruthy();
    // What to count is there from the start, locked until the switch is on.
    expect(screen.getByRole('radiogroup', { name: 'Count' }).closest('[inert]')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Count: locked\./ })).toBeTruthy();
    expect(screen.queryByText(/^For /)).toBeNull();
    fireEvent.click(toggle());
    expect(turnOn).toHaveBeenCalledWith('inbox');
  });

  it('offers what to count once on, and turns off', async () => {
    await show({ mail: 'inbox', state: 'ok' });
    fireEvent.click(screen.getByRole('radio', { name: 'All mail' }));
    expect(turnOn).toHaveBeenCalledWith('all');
    fireEvent.click(toggle());
    expect(turnOff).toHaveBeenCalled();
  });

  it('names the profile when there are several', async () => {
    await show({ profiles: [homeProfile(), WORK] });
    expect(screen.getByRole('heading', { name: 'For Personal' })).toBeTruthy();
  });

  it('asks to sign in first', async () => {
    await show({ connected: false });
    expect(screen.getByText('Sign in first')).toBeTruthy();
    expect(toggle().disabled).toBe(true);
    expect(screen.getAllByRole('button', { name: 'Sign in' })).toHaveLength(1);
  });

  it('has its own button when Google ended the sign-in for mail', async () => {
    await show({ mail: 'inbox', state: 'signed_out', profiles: [{ ...homeProfile(), account: { email: 'asha@example.com' } }] });
    expect(screen.getByText('Sign in first')).toBeTruthy();
    expect(button('Sign in')).toBeTruthy();
  });

  it('waits for Google', async () => {
    await show({ busy: true });
    expect(screen.getByText('Waiting for Google…')).toBeTruthy();
    expect(toggle().disabled).toBe(true);
  });

  it.each([
    ['on another device only', { mail: 'inbox', state: 'no_permission' }],
    ['unticked', { error: 'no_permission' }],
  ])('offers Allow when permission is missing: %s', async (_name, how) => {
    await show(how);
    expect(screen.getByText('Gmail is not allowed yet')).toBeTruthy();
    fireEvent.click(button('Allow'));
    expect(turnOn).toHaveBeenCalledWith('inbox');
  });

  it('says it is offline', async () => {
    await show({ mail: 'inbox', state: 'ok' });
    goOffline(true);
    expect(screen.getByText('No internet. The count comes back when you are online.')).toBeTruthy();
  });

  it('says reading failed and tries again', async () => {
    await show({ mail: 'all', state: 'ok', error: 'failed' });
    expect(screen.getByText('Could not read your unread count')).toBeTruthy();
    fireEvent.click(button('Try again'));
    expect(turnOn).toHaveBeenCalledWith('all');
  });

  it('says why a sign-in did not happen', async () => {
    await show({ error: 'canceled' });
    expect(screen.getByText('Sign-in was canceled')).toBeTruthy();
    expect(button('Allow')).toBeTruthy();
  });
});
