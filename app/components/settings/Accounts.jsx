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
import { askDataConsent } from '../../utilities/dataConsent';
import { hintOf } from './copy/read';
import { readyToSignIn, signInWords, useGoogleSignIn } from './useGoogleSignIn';
import { useOnline } from '../../hooks/useOnline';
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
      setError('missing');
      return;
    }
    const consent = askDataConsent('authenticationInfo'); // while the click is fresh
    if (consent !== true && !(await consent)) {
      setError('canceled');
      return;
    }
    if (!(await readyToSignIn())) {
      setError('offline');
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
      setError(signInErrorCode(err));
    } finally {
      setConnecting(false);
    }
  }, []);

  // The connection is back: that was all there was to say.
  const online = useOnline();
  useEffect(() => {
    if (online) setError((code) => (code === 'offline' ? null : code));
  }, [online]);

  const disconnect = useCallback(() => {
    disconnectSpotify();
    setConnected(false);
    setProfile(null);
    globalThis.dispatchEvent(new CustomEvent(SPOTIFY_ACCOUNT_CHANGED, { detail: { connected: false, profile: null } }));
  }, []);

  const words = error === 'missing' ? spotifyRow.missingError : signInWords(error);
  return { connected, profile, connecting, error: words, connect, disconnect };
};

// ─── Main export ──────────────────────────────────────────────────────────────

export const Accounts = () => {
  // Narrow selectors: the Google store flips `connecting`/`error`/`initialized`
  // frequently; subscribing to the whole store re-rendered the panel each time.
  const { connected, connecting, error, signIn } = useGoogleSignIn();
  const expired = useGoogleAccountStore((s) => s.expired);
  const profile = useGoogleAccountStore((s) => s.profile);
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
            description={hintOf(google)}
            connected={connected}
            connecting={connecting}
            error={error ?? (expired && !connecting ? signInWords('expired') : null)}
            profile={profile}
            onConnect={signIn}
            onDisconnect={disconnect}
          />
          {SPOTIFY_CLIENT_ID ? (
            <AccountCard
              anchor="account-spotify"
              icon={<SpotifyIcon size={16} />}
              serviceName={spotifyRow.label}
              description={hintOf(spotifyRow)}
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
