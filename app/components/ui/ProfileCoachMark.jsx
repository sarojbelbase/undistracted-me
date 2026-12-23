/**
 * ProfileCoachMark: a one-time pointer at the profile segment of the ModeDock.
 *
 * Replaces ProfileHintPill. The old hint was a second pill squeezed into the
 * top-left cluster, so the cluster held three different chip styles and the hint
 * itself said little ("New: Profiles. Quiet rooms for work and study."). A coach
 * mark anchored to the thing it explains is quieter (it leaves the cluster alone)
 * and more useful (it says what the control does).
 *
 * Gating is unchanged from ProfileHintPill so nobody sees it twice:
 *   - nothing until two or more profiles exist,
 *   - dismissal is device-local and permanent (`um_profile_hint_seen` in
 *     localStorage, never chrome.storage, never synced).
 *
 * Opening the switcher counts as having seen it, so the segment calls
 * `markProfileHintSeen()` on open.
 *
 * Props:
 *   anchorRef - ref to the profile segment button
 */
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { Popup } from './Popup';
import { Button } from './Button';
import { useProfilesStore } from '../../profiles/useProfilesStore';

/** Same key ProfileHintPill used: existing users who dismissed it stay dismissed. */
const HINT_SEEN_KEY = 'um_profile_hint_seen';

/** Popups sit above everything. A hint must not: dialogs start at 100 (see Modal). */
const BELOW_DIALOGS = 90;

function readSeen() {
  try {
    return localStorage.getItem(HINT_SEEN_KEY) === '1';
  } catch {
    return true; // Never nag if we cannot remember the dismissal.
  }
}

/** Persist dismissal. Safe to call from anywhere (private mode, jsdom). */
export function markProfileHintSeen() {
  try {
    localStorage.setItem(HINT_SEEN_KEY, '1');
  } catch {
    /* the in-memory state still hides it for this session */
  }
}

export function ProfileCoachMark({ anchorRef }) {
  const count = useProfilesStore((s) => s.profiles.length);
  const [seen, setSeen] = useState(readSeen);
  const [anchor, setAnchor] = useState(null);

  const dismiss = useCallback(() => {
    markProfileHintSeen();
    setSeen(true);
  }, []);

  // Measure once the segment is on screen. Popup positions from this snapshot.
  useLayoutEffect(() => {
    if (seen || count < 2) return;
    setAnchor(anchorRef.current?.getBoundingClientRect() ?? null);
  }, [seen, count, anchorRef]);

  // Escape dismisses, like every other transient surface in the app. While a
  // dialog is open Escape belongs to that dialog, so the hint waits its turn.
  useEffect(() => {
    if (seen || count < 2) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) dismiss();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [seen, count, dismiss]);

  if (seen || count < 2 || !anchor) return null;

  return (
    <Popup anchor={anchor} className="p-3.5 gap-2 w-60" style={{ zIndex: BELOW_DIALOGS }}>
      <div role="status" className="flex flex-col gap-2">
        <p className="um-coach__title">Switch profiles here</p>
        <p className="um-coach__text">
          Each profile has its own blocked sites, widgets and schedule.
        </p>
        <div className="flex justify-end">
          <Button variant="primary" size="sm" onClick={dismiss}>
            Got it
          </Button>
        </div>
      </div>
    </Popup>
  );
}
