/**
 * ProfileSection (P2-07): compact active-profile row for the toolbar popup.
 *
 * Shows the active profile's `ProfileTile` + name with a chevron affordance
 * that opens the shared `ProfileSwitcher`, anchored to the row (same anchor
 * pattern as `ProfileChip` on the Canvas). Hidden entirely until two or more
 * profiles exist, so a single-profile user never sees a redundant switcher.
 *
 * Self-contained: reads the profiles store and resolves the theme itself so it
 * needs no prop-drilling from PopupApp.
 *
 * @since 4.10.0
 */
import { useRef, useState } from "react";
import { ChevronDown } from '../../icons';
import { useProfilesStore } from "../../profiles/useProfilesStore";
import { useActiveProfile } from "../../profiles/activeProfile";
import { useProfileHex } from "../../hooks/useProfileHex";
import { ProfileTile } from "../ui/ProfileTile";
import { ProfileSwitcher } from "../ProfileSwitcher";
import { Button } from '../ui/Button';

export const ProfileSection = () => {
  const profiles = useProfilesStore((s) => s.profiles);
  const active = useActiveProfile();
  const hex = useProfileHex(active.color);

  const rowRef = useRef(null);
  const [anchor, setAnchor] = useState(null);

  // Hidden entirely until two or more profiles exist (mirrors ProfileChip).
  if (profiles.length < 2) return null;

  const open = () => {
    const rect = rowRef.current?.getBoundingClientRect();
    setAnchor(rect ?? null);
  };
  const close = () => setAnchor(null);

  return (
    <>
      <Button variant="bare"
        ref={rowRef}
        type="button"
        className="popup-profile popup-section"
        onClick={open}
        aria-haspopup="menu"
        aria-expanded={anchor != null}
        aria-label={`Switch profile, currently ${active.name}`}
      >
        <ProfileTile icon={active.icon} hex={hex} size="md" active />
        <span className="popup-profile__label">Active profile</span>
        <span className="popup-profile__name">{active.name}</span>
        <ChevronDown
          aria-hidden="true"
          className="popup-profile__chevron"
          size={14}
        />
      </Button>
      {anchor && <ProfileSwitcher anchor={anchor} onClose={close} />}
    </>
  );
};
