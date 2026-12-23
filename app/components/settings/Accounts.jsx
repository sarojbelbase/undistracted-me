/**
 * Accounts & data: who you are signed in as, then what happens to your data.
 *
 * One page on purpose. Sync runs through the Google account, so the two used to
 * point at each other from separate tabs.
 * Canvas mode: uses var(--card-*) / var(--w-*) CSS tokens only.
 */

import { useState, useEffect, useCallback } from 'react';
import { AccountCard } from '../ui/AccountCard';
import { SettingsRow } from '../ui/SettingsRow';
import { SettingsSection } from '../ui/SettingsSection';
import { IconTile } from '../ui/IconTile';
import { Data } from './Data';
import { accounts } from './copy/accounts';
import { useGoogleAccountStore } from '../../store/useGoogleAccountStore';
import { GoogleIcon, SpotifyIcon } from '../../assets/brand/icons';
import {
  SPOTIFY_CLIENT_ID,
  connectSpotify,
  disconnectSpotify,
  isSpotifyConnected,
  fetchAndCacheProfile as fetchSpotifyProfile,
  getSpotifyProfile,
} from '../../widgets/media/utils';
import { signInErrorCode } from '../../utilities/index';

const { rows, text } = accounts;
const google = rows['account-google'];
const spotifyRow = rows['account-spotify'];

// Event key shared with media/Widget.jsx for Spotify connect/disconnect sync.
const SPOTIFY_ACCOUNT_CHANGED = 'spotify_account_changed';

/** The words for a sign-in error code, or null when there is none. */
const signInWords = (code) => code && (text.signInError[code] ?? text.signInError.other);

// ─── Spotify tier label ───────────────────────────────────────────────────────

const spotifySubtitle = (profile) => {
  if (!profile) return null;
  const tier = profile.product;
  if (tier === 'premium') return text.premium;
  if (tier === 'free' || tier === 'open') return text.free;
  return profile.name ?? null;
};

// ─── Spotify state ────────────────────────────────────────────────────────────

const useSpotifyAccount = () => {
  const [connected, setConnected] = useState(() => isSpotifyConnected());
  const [profile, setProfile] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!connected) return;
    let cancelled = false;
    getSpotifyProfile().then(p => {
      if (!cancelled && p) setProfile(p);
    });
    return () => { cancelled = true; };
  }, [connected]);

  const connect = useCallback(async () => {
    if (!SPOTIFY_CLIENT_ID) {
      setError(spotifyRow.missingError);
      return;
    }
    setConnecting(true);
    setError(null);
    try {
      await connectSpotify();
      const p = await fetchSpotifyProfile();
      setConnected(true);
      if (p) setProfile(p);
      globalThis.dispatchEvent(new CustomEvent(SPOTIFY_ACCOUNT_CHANGED, { detail: { connected: true, profile: p } }));
    } catch (err) {
      setError(signInWords(signInErrorCode(err)));
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    disconnectSpotify();
    setConnected(false);
    setProfile(null);
    globalThis.dispatchEvent(new CustomEvent(SPOTIFY_ACCOUNT_CHANGED, { detail: { connected: false, profile: null } }));
  }, []);

  return { connected, profile, connecting, error, connect, disconnect };
};

// ─── Main export ──────────────────────────────────────────────────────────────

export const Accounts = () => {
  // Narrow selectors: the Google store flips `connecting`/`error`/`initialized`
  // frequently; subscribing to the whole store re-rendered the panel each time.
  const connected = useGoogleAccountStore((s) => s.connected);
  const connecting = useGoogleAccountStore((s) => s.connecting);
  const error = useGoogleAccountStore((s) => s.error);
  const expired = useGoogleAccountStore((s) => s.expired);
  const profile = useGoogleAccountStore((s) => s.profile);
  const connect = useGoogleAccountStore((s) => s.connect);
  const disconnect = useGoogleAccountStore((s) => s.disconnect);
  const spotify = useSpotifyAccount();

  return (
    <div className="settings-stack">
      <SettingsSection title={text.accounts}>
        <div className="settings-rows">
          <AccountCard
            anchor="account-google"
            icon={<GoogleIcon size={16} />}
            serviceName={google.label}
            description={google.hint}
            connected={connected}
            connecting={connecting}
            error={signInWords(error ?? (expired && !connecting ? 'expired' : null))}
            profile={profile}
            onConnect={connect}
            onDisconnect={disconnect}
          />
          {SPOTIFY_CLIENT_ID ? (
            <AccountCard
              anchor="account-spotify"
              icon={<SpotifyIcon size={16} />}
              serviceName={spotifyRow.label}
              description={spotifyRow.hint}
              connected={spotify.connected}
              connecting={spotify.connecting}
              error={spotify.error}
              profile={spotify.profile}
              profileSubtitle={spotifySubtitle(spotify.profile)}
              onConnect={spotify.connect}
              onDisconnect={spotify.disconnect}
            />
          ) : (
            <SettingsRow
              anchor="account-spotify"
              icon={<IconTile size="md" tone="favicon"><SpotifyIcon size={16} /></IconTile>}
              label={spotifyRow.label}
              description={spotifyRow.missing}
            />
          )}
        </div>
      </SettingsSection>

      <Data />
    </div>
  );
};
