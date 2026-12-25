/**
 * A small line at the top while one profile makes room for another, and while a
 * new one receives its setup for the first time. The page stays in view and
 * stays usable: nothing waits behind a cover.
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { rawLocal } from '../../profiles/fence';
import { canAddProfiles, useProfilesStore } from '../../profiles/useProfilesStore';
import { useSyncStore } from '../../sync/useSyncStore';
import { profiles as words } from '../settings/copy/profiles';

const { progress } = words.text;
const LONGEST_MS = 6_000;

/** An added profile that has never synced on this browser. */
const isNew = () => {
  const { profiles, activeId } = useProfilesStore.getState();
  return canAddProfiles() && !profiles.find((p) => p.id === activeId)?.home && !rawLocal.get('um_sync_at');
};

export function ProfileNote() {
  const [joining, setJoining] = useState(isNew);
  const switchingTo = useProfilesStore((s) => s.switchingTo);
  const profile = useProfilesStore((s) => s.profiles.find((p) => p.id === (s.switchingTo ?? s.activeId)));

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
    <div className="um-profile-note" role="status">
      <span className="um-profile-note__spin" aria-hidden="true" />
      {switchingTo ? progress.switching(profile.name) : progress.joining(profile.name)}
    </div>,
    document.body,
  );
}
