/**
 * Covers the page while one profile makes room for another, and while a new one
 * receives its setup for the first time. Without it you would see the page
 * empty, reload and fill up.
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { rawLocal } from '../../profiles/fence';
import { canAddProfiles, useProfilesStore } from '../../profiles/useProfilesStore';
import { useSyncStore } from '../../sync/useSyncStore';
import { useProfileHex } from '../../hooks/useProfileHex';
import { ProfileMark } from '../ui/ProfileMark';
import { profiles as words } from '../settings/copy/profiles';

const { veil } = words.text;
const LONGEST_MS = 6_000;

/** An added profile that has never synced on this browser. */
const isNew = () => {
  const { profiles, activeId } = useProfilesStore.getState();
  return canAddProfiles() && !profiles.find((p) => p.id === activeId)?.home && !rawLocal.get('um_sync_at');
};

export function ProfileVeil() {
  const [joining, setJoining] = useState(isNew);
  const switchingTo = useProfilesStore((s) => s.switchingTo);
  const profile = useProfilesStore((s) => s.profiles.find((p) => p.id === (s.switchingTo ?? s.activeId)));
  const hex = useProfileHex(profile?.color);

  useEffect(() => {
    if (!joining) return undefined;
    const done = () => setJoining(false);
    const timer = setTimeout(done, LONGEST_MS);
    const stop = useSyncStore.subscribe((sync, before) => {
      if (before.joining && !sync.joining) done();
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [joining]);

  if (!profile || (!switchingTo && !joining)) return null;
  return createPortal(
    <div className="um-veil" role="status">
      <ProfileMark icon={profile.icon} picture={profile.account?.picture} hex={hex} size="lg" />
      <p className="um-veil__text">
        {switchingTo ? veil.switching(profile.name) : veil.joining(profile.name)}
      </p>
    </div>,
    document.body,
  );
}
