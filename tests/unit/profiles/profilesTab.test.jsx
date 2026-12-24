/** The Profiles tab: the idea with one profile, a card each with more. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../app/utilities/googleAuth', async (original) => ({
  ...(await original()), isGoogleAuthAvailable: () => true,
}));

import { Profiles } from '../../../app/components/settings/Profiles';
import { homeProfile } from '../../../app/profiles/registry';
import { useProfilesStore } from '../../../app/profiles/useProfilesStore';
import { useGoogleAccountStore } from '../../../app/store/useGoogleAccountStore';
import { useSyncStore } from '../../../app/sync/useSyncStore';

const HOME = { ...homeProfile(), name: 'Personal', account: { email: 'sam@gmail.test' } };
const WORK = { id: 'w', name: 'Work', color: 'Blueberry', icon: 'briefcase', account: { email: 'sam@acme.test' } };
const show = async (profiles, state = {}) => {
  useProfilesStore.setState({ profiles, activeId: 'home', switchingTo: null, error: null, ...state });
  await act(async () => { render(<Profiles />); });
};
const card = (name) => screen.getByText(name).closest('.profile-card');
const goOffline = (off) => act(() => { window.dispatchEvent(new Event(off ? 'offline' : 'online')); });

const real = { ...useProfilesStore.getState() };
beforeEach(() => {
  localStorage.clear();
  globalThis.chrome = { identity: { launchWebAuthFlow: () => {} } };
  useGoogleAccountStore.setState({ connected: true, connecting: false, error: null, other: null });
  useSyncStore.setState({ state: 'idle', lastAt: Date.now() - 60_000 });
});
afterEach(() => {
  goOffline(false);
  cleanup();
  delete globalThis.chrome;
  useProfilesStore.setState(real, true);
});

describe('with one profile', () => {
  it('shows an example of two and one main action', async () => {
    await show([HOME]);
    const example = screen.getByRole('list', { name: 'For example' });
    expect(within(example).getAllByRole('listitem')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Add profile' }));
    expect(screen.getByRole('dialog', { name: 'Add profile' })).toBeTruthy();
  });

  it('offers to sign in when nobody is', async () => {
    useGoogleAccountStore.setState({ connected: false });
    await show([{ ...HOME, account: undefined }]);
    expect(screen.getByText('Not signed in')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
  });

  it('leads to the extension on the web version', async () => {
    delete globalThis.chrome;
    await show([HOME]);
    expect(screen.queryByRole('button', { name: 'Add profile' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Get the extension' }).href).toMatch(/^https:/);
  });
});

describe('with more profiles', () => {
  it('ends with a card that adds another', async () => {
    await show([HOME, WORK]);
    fireEvent.click(screen.getByRole('button', { name: /^Add profile/ }));
    expect(screen.getByRole('dialog', { name: 'Add profile' })).toBeTruthy();
  });

  it('marks the one in use and switches to another', async () => {
    const switchTo = vi.fn();
    await show([HOME, WORK], { switchTo });
    expect(within(card('Personal')).getByText('In use')).toBeTruthy();
    expect(within(card('Personal')).queryByRole('button', { name: /^Switch/ })).toBeNull();
    fireEvent.click(within(card('Work')).getByRole('button', { name: 'Switch to Work' }));
    expect(switchTo).toHaveBeenCalledWith('w');
  });

  it('can remove any but the first one, after a question', async () => {
    const remove = vi.fn(async () => true);
    await show([HOME, WORK], { remove });
    expect(screen.queryByRole('button', { name: 'Remove Personal' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Work' }));
    const dialog = screen.getByRole('dialog', { name: 'Remove Work?' });
    expect(remove).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: 'Remove profile' })); });
    expect(remove).toHaveBeenCalledWith('w');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('edits the name and needs one', async () => {
    const edit = vi.fn();
    await show([HOME, WORK], { edit });
    fireEvent.click(screen.getByRole('button', { name: 'Edit Work' }));
    const name = screen.getByRole('textbox', { name: 'Name' });
    fireEvent.change(name, { target: { value: '  ' } });
    expect(screen.getByRole('button', { name: 'Save' }).disabled).toBe(true);
    fireEvent.change(name, { target: { value: ' Studio ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(edit).toHaveBeenCalledWith('w', { name: 'Studio', color: 'Blueberry', icon: 'briefcase' });
  });

  it('says so and stops offering at eight', async () => {
    await show([HOME, ...Array.from({ length: 7 }, (_, i) => ({ ...WORK, id: `p${i}`, name: `Work ${i}` }))]);
    expect(screen.queryByRole('button', { name: /^Add profile/ })).toBeNull();
    expect(screen.getByText('You have 8 profiles, which is the most there can be')).toBeTruthy();
  });
});

describe('without internet', () => {
  const NO_INTERNET = 'No internet right now. Try again when you are back online.';

  it('says so in the add dialog, opens no window and can be tried again', async () => {
    const signInToAdd = vi.fn(async () => ({ draft: { tokens: {}, account: { email: 'new@acme.test' }, name: 'New', color: 'Rose', icon: 'star' } }));
    await show([HOME], { signInToAdd });
    fireEvent.click(screen.getByRole('button', { name: 'Add profile' }));
    goOffline(true);
    const go = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' })); });
    await go();
    expect(screen.getByRole('alert').textContent).toBe(NO_INTERNET);
    expect(signInToAdd).not.toHaveBeenCalled();
    goOffline(false);
    await go();
    expect(screen.getByRole('textbox', { name: 'Name' }).value).toBe('New');
  });

  it('takes the message away by itself when the connection is back', async () => {
    useGoogleAccountStore.setState({ connected: false });
    await show([HOME, WORK]);
    goOffline(true);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Sign in' })); });
    expect(screen.getByRole('alert').textContent).toBe(NO_INTERNET);
    goOffline(false);
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});
