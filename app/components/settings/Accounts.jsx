/**
 * Accounts: Google + Spotify account management.
 * A sub menu on the left picks the service, the detail pane on the right shows
 * its account card and what the account is used for.
 * Self-contained: no AccountsDialog dependency.
 * Canvas mode: uses var(--card-*) / var(--w-*) CSS tokens only.
 *
 * Props:
 *   accountId        'google' | 'spotify' : selected service
 *   onAccountChange  (id) => void
 *   onNavigate       (tabId) => void : jump to another Settings tab
 */

import { useState, useEffect, useCallback } from 'react';
import { AccountCard } from '../ui/AccountCard';
import { RailTabs } from '../ui/RailTabs';
import { SettingsRow } from '../ui/SettingsRow';
import { SettingsSection } from '../ui/SettingsSection';
import { IconTile } from '../ui/IconTile';
import { EmptyState } from '../ui/EmptyState';
import { Button } from '../ui/Button';
import { CalendarDateFill, CheckCircleFill, PersonFill, CloudArrowUpFill, PlayCircleFill, MusicNoteBeamed } from '../../icons';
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
import { friendlyError } from '../../utilities/index';

// Event key shared with media/Widget.jsx for Spotify connect/disconnect sync.
const SPOTIFY_ACCOUNT_CHANGED = 'spotify_account_changed';

const GOOGLE_DESCRIPTION = 'Calendar, tasks and contacts, synced across devices';
const SPOTIFY_DESCRIPTION = 'Playback control and now playing';

// ─── Spotify tier label ───────────────────────────────────────────────────────

const spotifySubtitle = (profile) => {
  if (!profile) return null;
  const tier = profile.product;
  if (tier === 'premium') return 'Spotify Premium';
  if (tier === 'free' || tier === 'open') return 'Spotify Free';
  return profile.name ?? null;
};

const GOOGLE_USES = [
  { id: 'calendar', icon: CalendarDateFill, label: 'Calendar', description: 'Events widget and the Notch' },
  { id: 'tasks', icon: CheckCircleFill, label: 'Tasks', description: 'Tasks widget and Focus Mode' },
  { id: 'contacts', icon: PersonFill, label: 'Contacts', description: 'Birthdays in Occasions' },
];

const SPOTIFY_USES = [
  { id: 'playback', icon: PlayCircleFill, label: 'Playback', description: 'Media widget' },
  { id: 'now-playing', icon: MusicNoteBeamed, label: 'Now playing', description: 'Focus Mode music panel' },
];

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
      setError('Spotify client ID not configured.');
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
      setError(friendlyError(err));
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

// Sub menu status: one muted line plus a dot (on / off / error).
const statusOf = ({ connected, connecting, error, subtitle }) => {
  if (error) return { meta: 'Needs attention', status: 'error' };
  if (connecting) return { meta: 'Connecting…', status: 'off' };
  if (connected) return { meta: subtitle ?? 'Connected', status: 'on' };
  return { meta: 'Not connected', status: 'off' };
};

const UsedBy = ({ uses, children }) => (
  <SettingsSection title="Used by">
    <div className="settings-rows">
      {uses.map(({ id, icon: Glyph, label, description }) => (
        <SettingsRow
          key={id}
          icon={<IconTile size="md" tone="neutral"><Glyph size={13} /></IconTile>}
          label={label}
          description={description}
        />
      ))}
      {children}
    </div>
  </SettingsSection>
);

// ─── Main export ──────────────────────────────────────────────────────────────

export const Accounts = ({ accountId = 'google', onAccountChange, onNavigate }) => {
  // Narrow selectors: the Google store flips `connecting`/`error`/`initialized`
  // frequently; subscribing to the whole store re-rendered the panel each time.
  const connected = useGoogleAccountStore((s) => s.connected);
  const connecting = useGoogleAccountStore((s) => s.connecting);
  const error = useGoogleAccountStore((s) => s.error);
  const profile = useGoogleAccountStore((s) => s.profile);
  const connect = useGoogleAccountStore((s) => s.connect);
  const disconnect = useGoogleAccountStore((s) => s.disconnect);
  const spotify = useSpotifyAccount();

  const spotifyAvailable = Boolean(SPOTIFY_CLIENT_ID);
  const spotifyProfile = spotify.profile ? { ...spotify.profile, picture: spotify.profile.avatar ?? null } : null;
  const spotifySub = spotifySubtitle(spotify.profile);

  const google = statusOf({ connected, connecting, error, subtitle: profile?.email });
  const spotifyStatus = spotifyAvailable
    ? statusOf({ ...spotify, subtitle: spotifySub })
    : { meta: 'Not available', status: 'off' };

  const tabs = [
    { id: 'google', label: 'Google', icon: <IconTile size="sm" tone="favicon"><GoogleIcon size={14} /></IconTile>, ...google },
    { id: 'spotify', label: 'Spotify', icon: <IconTile size="sm" tone="favicon"><SpotifyIcon size={14} /></IconTile>, ...spotifyStatus },
  ];

  return (
    <div className="settings-accounts">
      <RailTabs
        variant="sub"
        idPrefix="account"
        ariaLabel="Accounts"
        tabs={tabs}
        active={accountId}
        onChange={onAccountChange}
      />

      <div
        role="tabpanel"
        id={`account-panel-${accountId}`}
        aria-labelledby={`account-tab-${accountId}`}
        className="settings-accounts__detail"
      >
        {accountId === 'google' && (
          <>
            <AccountCard
              icon={<GoogleIcon size={18} />}
              serviceName="Google"
              description={GOOGLE_DESCRIPTION}
              connected={connected}
              connecting={connecting}
              error={error}
              profile={profile}
              connectLabel="Connect"
              onConnect={connect}
              onDisconnect={disconnect}
            />
            <UsedBy uses={GOOGLE_USES}>
              <SettingsRow
                icon={<IconTile size="md" tone="neutral"><CloudArrowUpFill size={13} /></IconTile>}
                label="Sync"
                description="Settings and widgets on your other devices"
              >
                <Button variant="ghost" size="sm" onClick={() => onNavigate?.('data')}>Open Data</Button>
              </SettingsRow>
            </UsedBy>
          </>
        )}

        {accountId === 'spotify' && !spotifyAvailable && (
          <EmptyState size="sm" title="Spotify is not set up" text="This build has no Spotify client ID." />
        )}

        {accountId === 'spotify' && spotifyAvailable && (
          <>
            <AccountCard
              icon={<SpotifyIcon size={18} />}
              serviceName="Spotify"
              description={SPOTIFY_DESCRIPTION}
              connected={spotify.connected}
              connecting={spotify.connecting}
              error={spotify.error}
              profile={spotifyProfile}
              profileSubtitle={spotifySub}
              connectLabel="Connect"
              onConnect={spotify.connect}
              onDisconnect={spotify.disconnect}
            />
            <UsedBy uses={SPOTIFY_USES} />
          </>
        )}
      </div>
    </div>
  );
};
