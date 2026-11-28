/**
 * ProfileChip (P2-01): the Canvas top-left pill that shows the active profile
 * and opens the profile switcher popover (P2-02).
 *
 * Composed from the shared `PillButton` primitive plus a small colour dot that
 * resolves to the active profile's accent tone (light `hex`, dark `darkHex`).
 * Hidden entirely until two or more profiles exist, and collapses to the dot
 * only on narrow viewports (responsive, like the Focus and Note pills).
 *
 * The chip is self-contained: it reads the profiles store and resolves the
 * theme itself, so it can be reused on other surfaces (e.g. P2-06) without
 * prop-drilling. Pass `fm` to render it with Focus Mode `--fm-*` tokens (dark
 * dot tone + dark glass pill) on the Focus Mode top bar.
 *
 * @since 4.10.0
 */
import { useRef, useState } from "react";
import { PillButton } from "./PillButton";
import { useProfilesStore } from "../../profiles/useProfilesStore";
import { useActiveProfile } from "../../profiles/activeProfile";
import { resolveAccentHex } from "../../constants/accents";
import { useSettingsStore } from "../../store";
import { useAutoTheme } from "../../hooks/useAutoTheme";
import { ProfileSwitcher } from "../ProfileSwitcher";

export function ProfileChip({ fm = false }) {
  const profiles = useProfilesStore((s) => s.profiles);
  const active = useActiveProfile();

  const mode = useSettingsStore((s) => s.mode);
  const accent = useSettingsStore((s) => s.accent);
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const effectiveMode = useAutoTheme(mode, accent, cardStyle, { apply: false });
  // Focus Mode is always dark, so force dark dot tones there.
  const isDark = fm || effectiveMode === "dark";

  const chipRef = useRef(null);
  const [anchor, setAnchor] = useState(null);

  // Hidden entirely until two or more profiles exist.
  if (profiles.length < 2) return null;

  const dotColor = resolveAccentHex(active.color, isDark);

  const open = () => {
    const rect = chipRef.current?.getBoundingClientRect();
    setAnchor(rect ?? null);
  };
  const close = () => setAnchor(null);

  return (
    <>
      <span ref={chipRef} className="shrink-0">
        <PillButton fm={fm} onClick={open} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="shrink-0 rounded-full"
            style={{ width: 8, height: 8, backgroundColor: dotColor }}
          />
          {/* Accessible name: PillButton forwards no aria-label, so carry the
              name on an always-visible sr-only span and hide the visual label
              from the accessibility tree (it collapses on narrow widths). */}
          <span className="um-sr-only">{active.name}</span>
          <span aria-hidden="true" className="hidden sm:inline whitespace-nowrap">
            {active.name}
          </span>
        </PillButton>
      </span>
      {anchor && <ProfileSwitcher anchor={anchor} onClose={close} fm={fm} />}
    </>
  );
}
