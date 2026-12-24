import { useState, useEffect } from 'react';
import { SpotifyIcon as SpotifyBrandIcon } from '../../assets/brand/icons';
import { isSpotifyConnected, getSpotifyProfile, fetchAndCacheProfile } from './utils';
import { SPOTIFY_ACCOUNT_CHANGED } from './hooks/useSpotifyPlayback';
import { IntegrationRow } from '../../components/ui/IntegrationRow';
import { useUIStore } from '../../store/useUIStore';
import { MEDIA_COPY as copy } from './copy';
import { SettingsRow, SettingsRows } from '../../components/ui/SettingsRow';
import { DialogBody } from '../../components/ui/StepDialog';

const spotifyTierLabel = (profile) => {
  if (!profile) return null;
  if (profile.product === 'premium') return copy.spotify.plan.premium;
  if (profile.product === 'free' || profile.product === 'open') return copy.spotify.plan.free;
  return null;
};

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

      <IntegrationRow
        icon={<SpotifyBrandIcon size={22} />}
        label={copy.spotify.label}
        description={copy.spotify.hint}
        privacyLabel={copy.spotify.privacyFact}
        connected={connected}
        profile={profile ? { ...profile, picture: profile.avatar ?? null } : null}
        profileSubtitle={spotifyTierLabel(profile)}
        onConnect={handleConnect}
      />

      <SettingsRows>
        <SettingsRow label={copy.sources.label} description={copy.sources.description} />
      </SettingsRows>

    </DialogBody>
  );
};
