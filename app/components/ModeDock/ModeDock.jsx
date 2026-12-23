/**
 * ModeDock: the top-left controls, one capsule.
 *
 *     [ Focus ] | [ note ] | [ (tile) Work v ]
 *
 * Focus and Note are places you go. The profile is whose new tab this is, so its
 * part carries the profile's colour and always shows the name. It appears with
 * the second profile and is the tile alone under 640px.
 *
 * FocusDock is the same in Focus Mode, with "Canvas" in place of the two modes.
 * Styling: app/styles/_v5-polish.scss (.um-dock*).
 */
import { useRef, useState } from 'react';
import { ChevronDown, ChevronLeft } from '../../icons';
import { FocusModeButton } from '../ui/FocusModeButton';
import { NoteModeButton } from '../ui/NoteModeButton';
import { TooltipBtn } from '../ui/TooltipBtn';
import { ProfileTile } from '../ui/ProfileTile';
import { SyncLine } from '../ui/SyncLine';
import { ProfileSwitcher } from '../ProfileSwitcher';
import { useActiveProfile, useProfilesStore } from '../../profiles/useProfilesStore';
import { isSyncProblem } from '../../sync/useSyncLine';
import { useSyncStore } from '../../sync/useSyncStore';
import { useUIStore } from '../../store/useUIStore';
import { profiles as words } from '../settings/copy/profiles';
import { useProfileHex } from '../../hooks/useProfileHex';
import { Button } from '../ui/Button';

const manage = (what) =>
  useUIStore.getState().openSettingsDialog(what === 'add' ? 'addProfile' : 'profiles');

/** The profile zone: tile + name + chevron, opens the switcher. */
function ProfileSegment({ fm = false }) {
  const active = useActiveProfile();
  const hex = useProfileHex(active.color, { fm });
  const problem = useSyncStore((s) => isSyncProblem(s.state));

  const ref = useRef(null);
  const [anchor, setAnchor] = useState(null);
  const isOpen = anchor !== null;

  const toggle = () => {
    if (isOpen) {
      setAnchor(null);
      return;
    }
    setAnchor(ref.current?.getBoundingClientRect() ?? null);
  };

  return (
    <>
      <Button variant="bare"
        ref={ref}
        type="button"
        className="um-dock__profile"
        style={{ '--profile': hex }}
        aria-haspopup="true"
        aria-expanded={isOpen}
        aria-label={words.text.current(active.name)}
        onClick={toggle}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <ProfileTile
          icon={active.icon}
          hex={hex}
          size="sm"
          active
        />
        <span className="um-dock__name">{active.name}</span>
        {problem && <span className="um-dock__dot" aria-hidden="true" />}
        <ChevronDown size={9} aria-hidden="true" className="um-dock__chev" />
      </Button>

      {isOpen && (
        <ProfileSwitcher
          anchor={anchor}
          onClose={() => setAnchor(null)}
          onManage={manage}
          status={<SyncLine />}
          fm={fm}
        />
      )}
    </>
  );
}

/** Thin vertical rule between zones. */
const Rule = () => <span className="um-dock__rule" aria-hidden="true" />;

/** Canvas: Focus | Note | profile. */
export function ModeDock({ isDark, onOpenFocus, onOpenNote }) {
  const hasProfiles = useProfilesStore((s) => s.profiles.length > 1);

  return (
    <div className="um-dock" role="group" aria-label="Modes and profile">
      <FocusModeButton isDark={isDark} onClick={onOpenFocus} bare />
      <Rule />
      <NoteModeButton isDark={isDark} onClick={onOpenNote} bare />
      {hasProfiles && (
        <>
          <Rule />
          <ProfileSegment />
        </>
      )}
    </div>
  );
}

/** Focus Mode: Canvas back button | profile, on the dark glass surface. */
export function FocusDock({ onExit, settingsOpen = false }) {
  const hasProfiles = useProfilesStore((s) => s.profiles.length > 1);

  return (
    <div className="um-dock um-dock--fm" role="group" aria-label="Navigation and profile">
      <TooltipBtn
        onClick={onExit}
        className="um-dock__back"
        tooltip={settingsOpen ? null : 'Back to Canvas'}
      >
        <ChevronLeft size={13} aria-hidden="true" />
        <span>Canvas</span>
      </TooltipBtn>
      {hasProfiles && (
        <>
          <Rule />
          <ProfileSegment fm />
        </>
      )}
    </div>
  );
}
