/**
 * ProfileHintPill (P3-05): one-time "New: Profiles" hint next to the Canvas
 * `ProfileChip`, introducing Profiles after the P3 rollout.
 *
 * Gating mirrors `ProfileChip`: it renders nothing until two or more profiles
 * exist, so the hint is never orphaned. Dismissal is device-local and permanent:
 * a `um_profile_hint_seen` flag in `localStorage` (never `chrome.storage`, never
 * synced), read once at mount and written on dismiss.
 *
 * The whole chip is the dismiss control (a shared `TintedChip`), with a plain
 * glyph as the visual affordance, so there is one focus stop and one action.
 *
 * @since 4.11.0
 */
import { useCallback, useState } from "react";
import { XLg } from "react-bootstrap-icons";
import { TintedChip } from "./TintedChip";
import { useProfilesStore } from "../../profiles/useProfilesStore";

/** Device-local dismissal flag. Not synced, not chrome.storage. */
const HINT_SEEN_KEY = "um_profile_hint_seen";

/** Read the flag once. Storage can throw in private mode or jsdom. */
function readHintSeen() {
  try {
    return localStorage.getItem(HINT_SEEN_KEY) === "1";
  } catch {
    return true; // Never nag if we cannot remember the dismissal.
  }
}

export function ProfileHintPill() {
  const profiles = useProfilesStore((s) => s.profiles);
  const [seen, setSeen] = useState(readHintSeen);

  const dismiss = useCallback(() => {
    setSeen(true);
    try {
      localStorage.setItem(HINT_SEEN_KEY, "1");
    } catch {
      /* ignore: the in-memory flag still hides it for this session */
    }
  }, []);

  if (seen || profiles.length < 2) return null;

  return (
    <TintedChip
      size="sm"
      onClick={dismiss}
      aria-label="New: Profiles. Quiet rooms for work and study. Dismiss hint."
      className="hidden sm:flex items-center gap-1.5"
    >
      New: Profiles. Quiet rooms for work and study.
      <XLg size={8} aria-hidden="true" />
    </TintedChip>
  );
}
