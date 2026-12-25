/**
 * A small line at the top while one profile makes room for another, and while a
 * new one receives its setup for the first time. The page stays in view and
 * stays usable: nothing waits behind a cover.
 */
import { createPortal } from 'react-dom';
import { canAddProfiles, useProfilesStore } from '../../profiles/useProfilesStore';
import { useSyncStore } from '../../sync/useSyncStore';
import { profiles as words } from '../settings/copy/profiles';

const { progress } = words.text;

export function ProfileNote() {
  const switchingTo = useProfilesStore((s) => s.switchingTo);
  const profile = useProfilesStore((s) => s.profiles.find((p) => p.id === (s.switchingTo ?? s.activeId)));
  // Said by the sync engine itself, so a signed out profile shows nothing.
  const firstSync = useSyncStore((s) => s.joining);
  const joining = firstSync && canAddProfiles() && !profile?.home;

  if (!profile || (!switchingTo && !joining)) return null;
  return createPortal(
    <div className="um-profile-note" role="status">
      <span className="um-profile-note__spin" aria-hidden="true" />
      {switchingTo ? progress.switching(profile.name) : progress.joining(profile.name)}
    </div>,
    document.body,
  );
}
