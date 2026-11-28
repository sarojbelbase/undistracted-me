/**
 * ProfileSection (P2-07): compact active-profile row for the toolbar popup.
 *
 * Shows the active profile's colour dot + name with a chevron affordance that
 * opens the shared `ProfileSwitcher`, anchored to the row (same anchor pattern
 * as `ProfileChip` on the Canvas). Hidden entirely until two or more profiles
 * exist, so a single-profile user never sees a redundant switcher.
 *
 * Self-contained: reads the profiles store and resolves the theme itself so it
 * needs no prop-drilling from PopupApp.
 *
 * @since 4.10.0
 */
import { useRef, useState } from "react";
import { ChevronDown } from "react-bootstrap-icons";
import { useProfilesStore } from "../../profiles/useProfilesStore";
import { useActiveProfile } from "../../profiles/activeProfile";
import { resolveAccentHex } from "../../constants/accents";
import { useSettingsStore } from "../../store";
import { useAutoTheme } from "../../hooks/useAutoTheme";
import { ProfileSwitcher } from "../ProfileSwitcher";

export const ProfileSection = () => {
  const profiles = useProfilesStore((s) => s.profiles);
  const active = useActiveProfile();

  const mode = useSettingsStore((s) => s.mode);
  const accent = useSettingsStore((s) => s.accent);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const effectiveMode = useAutoTheme(mode, accent, cardStyle, { apply: false });
  const isDark = effectiveMode === "dark";

  const rowRef = useRef(null);
  const [anchor, setAnchor] = useState(null);

  // Hidden entirely until two or more profiles exist (mirrors ProfileChip).
  if (profiles.length < 2) return null;

  const dotColor = resolveAccentHex(active.color, isDark);

  const open = () => {
    const rect = rowRef.current?.getBoundingClientRect();
    setAnchor(rect ?? null);
  };
  const close = () => setAnchor(null);

  return (
    <>
      <button
        ref={rowRef}
        type="button"
        className="popup-profile popup-section"
        onClick={open}
        aria-haspopup="menu"
        aria-expanded={anchor != null}
        aria-label={`Switch profile, currently ${active.name}`}
      >
        <span
          aria-hidden="true"
          className="popup-profile__dot"
          style={{ backgroundColor: dotColor }}
        />
        <span className="popup-profile__label">Active profile</span>
        <span className="popup-profile__name">{active.name}</span>
        <ChevronDown
          aria-hidden="true"
          className="popup-profile__chevron"
          size={14}
        />
      </button>
      {anchor && <ProfileSwitcher anchor={anchor} onClose={close} />}
    </>
  );
};
