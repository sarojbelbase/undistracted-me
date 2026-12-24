/** Accounts & data without internet: it says so, opens nothing and can be tried again. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ signInToGoogle: vi.fn(), connectSpotify: vi.fn() }));
vi.mock('../../../app/utilities/googleAuth', async (original) => ({
  ...(await original()), isGoogleAuthAvailable: () => true, signInToGoogle: mocks.signInToGoogle,
}));
vi.mock('../../../app/widgets/media/utils', async (original) => ({
  ...(await original()),
  SPOTIFY_CLIENT_ID: 'test',
  isSpotifyConnected: () => false,
  connectSpotify: mocks.connectSpotify,
  fetchAndCacheProfile: async () => ({ name: 'Sam', product: 'premium' }),
}));

import { Accounts } from '../../../app/components/settings/Accounts';
import { accounts } from '../../../app/components/settings/copy/accounts';
import { useGoogleAccountStore } from '../../../app/store/useGoogleAccountStore';

const { offline } = accounts.text.signInError;
const goOffline = (off) => act(() => { window.dispatchEvent(new Event(off ? 'offline' : 'online')); });
const press = (name) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });

beforeEach(() => {
  vi.clearAllMocks();
  useGoogleAccountStore.setState({ connected: false, connecting: false, error: null, expired: false });
});
afterEach(() => {
  goOffline(false);
  cleanup();
});

it.each([
  ['Google', () => mocks.signInToGoogle],
  ['Spotify', () => mocks.connectSpotify],
])('%s', async (name, opened) => {
  opened().mockRejectedValue(new Error('canceled'));
  render(<Accounts />);
  goOffline(true);
  await press(`Connect ${name}`);
  expect(screen.getByText(offline)).toBeTruthy();
  expect(opened()).not.toHaveBeenCalled();

  goOffline(false);
  await waitFor(() => expect(screen.queryByText(offline)).toBeNull());
  await press(`Connect ${name}`);
  expect(opened()).toHaveBeenCalledTimes(1);
});
