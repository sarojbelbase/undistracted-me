import { useState, useEffect } from 'react';
import { SpotifyIcon } from '../../assets/brand/icons';
import { isSpotifyConnected, getSpotifyProfile, fetchAndCacheProfile } from './utils';
import { SPOTIFY_ACCOUNT_CHANGED } from './hooks/useSpotifyPlayback';
import { Window } from '../../icons';
import { AccountRow } from '../../components/ui/AccountRow';
import { IconTile } from '../../components/ui/IconTile';
import { useUIStore } from '../../store/useUIStore';
import { MEDIA_COPY as copy } from './copy';
import { hintOf } from '../../components/settings/copy/read';
import { SettingsRow, SettingsRows } from '../../components/ui/SettingsRow';
import { DialogBody } from '../../components/ui/StepDialog';

export const SpotifySettings = ({ onClose = null }) => {
  const [connected, setConnected] = useState(() => isSpotifyConnected());
  const [profile, setProfile] = useState(null);

  // Close this widget's settings modal before opening the Accounts dialog so
  // the two dialogs never stack on top of each other.
  const handleConnect = () => {
    onClose?.();
    useUIStore.getState().openAccountsDialog();
  };

  useEffect(() => {
    // fetchAndCacheProfile hits the Spotify API and returns avatar; fall back to
    // the cached storage profile (name+product only) ONLY if the API returned
    // nothing. (Previously the `.finally` always re-read the cached no-avatar
    // copy and overwrote the avatar-bearing profile.)
    let cancelled = false;
    fetchAndCacheProfile()
      .then((p) => {
        if (cancelled) return null;
        if (p) { setProfile(p); return null; }
        return getSpotifyProfile();
      })
      .then((p) => { if (p && !cancelled) setProfile(p); })
      .catch(() => { });
    return () => { cancelled = true; };
  }, []);

  // Sync when Accounts settings tab fires SPOTIFY_ACCOUNT_CHANGED on this window.
  // (globalThis.storage only fires on *other* tabs: useless here.)
  useEffect(() => {
    const handler = ({ detail }) => {
      setConnected(detail.connected);
      if (detail.connected) {
        // Profile with avatar comes back from fetchAndCacheProfile inside Accounts tab
        fetchAndCacheProfile().then(p => { if (p) setProfile(p); }).catch(() => { });
      } else {
        setProfile(null);
      }
    };
    globalThis.addEventListener(SPOTIFY_ACCOUNT_CHANGED, handler);
    return () => globalThis.removeEventListener(SPOTIFY_ACCOUNT_CHANGED, handler);
  }, []);

  return (
    <DialogBody>
      <SettingsRows>
        <AccountRow
          icon={<SpotifyIcon size={14} />}
          label={copy.spotify.label}
          hint={copy.spotify.hint}
          account={{ connected, who: profile?.name, open: handleConnect }}
        />
        <SettingsRow
          icon={<IconTile><Window size={12} /></IconTile>}
          label={copy.sources.label}
          description={hintOf(copy.sources)}
        />
      </SettingsRows>
    </DialogBody>
  );
};
