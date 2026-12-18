/**
 * ModeDock: the top-left control group, rebuilt as ONE capsule.
 *
 * Before: a joined Focus | Note capsule, then a separate ProfileChip pill (22px
 * tall, text-xs, 8px dot, label hidden under 640px), then a third ProfileHintPill.
 * Three surfaces, two heights, two chip styles. The profile control read as an
 * afterthought stuck on the side.
 *
 * After: one 36px capsule, three zones, one rule between them.
 *
 *     [ moon  Focus ]  |  [ note ]  |  [ (tile) Study  v ]
 *       mode               mode          context
 *
 * Modes (Focus, Note) are places you go. The profile is the context you are in,
 * so its segment carries the profile colour as a quiet wash and shows its name at
 * all times. Focus and Note keep their hover-to-reveal labels and shortcut hint
 * (their buttons are reused untouched, in `bare` mode).
 *
 * FocusDock is the Focus Mode twin: same anatomy, `--fm-*` tokens, with the
 * "Canvas" back button taking the place of the two mode buttons. It replaces the
 * back-button + <ProfileChip fm /> pair in FocusMode/zones/TopZone.jsx.
 *
 * The profile segment hides until two or more profiles exist (unchanged rule),
 * and collapses to the tile alone under 640px.
 *
 * Styling: app/styles/_v5-polish.scss (.um-dock*). Tokens only, no hex.
 *
 * Usage (CanvasView.jsx, replaces the whole `absolute top-5 left-5` cluster):
 *   <div className="absolute top-5 left-5 z-50 flex items-center gap-2">
 *     <ModeDock isDark={isDark} onOpenFocus={openFocusMode} onOpenNote={openNoteMode} />
 *   </div>
 *
 * Usage (TopZone.jsx NavBar, replaces the left cluster):
 *   <FocusDock onExit={onExit} settingsOpen={settingsOpen} />
 */
import { useRef, useState } from 'react';
import { ChevronDown, ChevronLeft } from '../../icons';
import { FocusModeButton } from '../ui/FocusModeButton';
import { NoteModeButton } from '../ui/NoteModeButton';
import { TooltipBtn } from '../ui/TooltipBtn';
import { ProfileTile } from '../ui/ProfileTile';
import { ProfileCoachMark, markProfileHintSeen } from '../ui/ProfileCoachMark';
import { ProfileSwitcher } from '../ProfileSwitcher';
import { useProfilesStore } from '../../profiles/useProfilesStore';
import { useActiveProfile } from '../../profiles/activeProfile';
import { isProfileStrict } from '../../profiles/strict';
import { useProfileHex } from '../../hooks/useProfileHex';
import { Button } from '../ui/Button';

/** The profile zone: tile + name + chevron, opens the switcher. */
function ProfileSegment({ fm = false }) {
  const active = useActiveProfile();
  const hex = useProfileHex(active.color, { fm });
  const strict = isProfileStrict(active);

  const ref = useRef(null);
  const [anchor, setAnchor] = useState(null);
  const isOpen = anchor !== null;

  const toggle = () => {
    if (isOpen) {
      setAnchor(null);
      return;
    }
    markProfileHintSeen(); // opening the switcher counts as having seen the coach mark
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
        aria-label={`Profile: ${active.name}. Switch profile.`}
        onClick={toggle}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* key={id}: a fresh tile mounts on every switch, which replays the
            220ms "pop" so the change is felt, not just read. */}
        <ProfileTile
          key={active.id}
          icon={active.icon}
          hex={hex}
          size="sm"
          active
          locked={strict}
          className="um-tile--pop"
        />
        <span className="um-dock__name">{active.name}</span>
        <ChevronDown size={9} aria-hidden="true" className="um-dock__chev" />
      </Button>

      {isOpen && <ProfileSwitcher anchor={anchor} onClose={() => setAnchor(null)} fm={fm} />}
      {!isOpen && !fm && <ProfileCoachMark anchorRef={ref} />}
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
