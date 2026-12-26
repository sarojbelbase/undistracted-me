/**
 * The islands in the top corners.
 *
 *     [ Focus | Note ]  [ Offline ]    [ (icon) Work v | (mail) 2 unread ]  [ controls ]
 *
 * Left is where you can go. The profile is whose new tab this is, so it sits
 * apart, in the corner where a browser keeps its accounts: ControlCluster draws
 * ProfileIsland next to itself. It appears with the second profile, or with the
 * first when that one counts its unread mail, and is the icon alone in a narrow
 * window. "Offline" comes last on its side, so nothing else moves when it appears.
 *
 * FocusDock is the same in Focus Mode, with "Canvas" in place of the two modes.
 * Styling: app/styles/_v5-polish.scss (.um-dock*).
 */
import { useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, WifiOff } from '../../icons';
import { FocusModeButton } from '../ui/FocusModeButton';
import { NoteModeButton } from '../ui/NoteModeButton';
import { TooltipBtn } from '../ui/TooltipBtn';
import { ProfileMark } from '../ui/ProfileMark';
import { SyncLine } from '../ui/SyncLine';
import { UnreadButton } from '../ui/UnreadMail';
import { ProfileSwitcher } from '../ProfileSwitcher';
import { DOCK } from '../../constants/copy';
import { useActiveProfile, useProfilesStore } from '../../profiles/useProfilesStore';
import { isSyncProblem } from '../../sync/useSyncLine';
import { useSyncStore } from '../../sync/useSyncStore';
import { useUIStore } from '../../store/useUIStore';
import { profiles as words } from '../settings/copy/profiles';
import { useUnread } from '../../mail/useMailStore';
import { useOnline } from '../../hooks/useOnline';
import { useProfileHex } from '../../hooks/useProfileHex';
import { Button } from '../ui/Button';

const manage = (what) =>
  useUIStore.getState().openSettingsDialog(what === 'add' ? 'addProfile' : 'profiles');

const cls = (...names) => names.filter(Boolean).join(' ');

/** Whose new tab this is: icon, name, the switcher behind it and the unread mail. */
function Island({ fm, active, unread }) {
  const hex = useProfileHex(active.color, { fm });
  const problem = useSyncStore((s) => isSyncProblem(s.state));

  const ref = useRef(null);
  const [anchor, setAnchor] = useState(null);
  const isOpen = anchor !== null;

  return (
    <>
      <div
        ref={ref}
        className={cls('um-dock um-dock__who', fm && 'um-dock--fm')}
        data-open={isOpen || undefined}
        style={{ '--profile': hex }}
      >
        <Button variant="bare"
          className="um-dock__profile"
          aria-haspopup="true"
          aria-expanded={isOpen}
          aria-label={words.text.current(active.name, problem)}
          onClick={() => setAnchor(isOpen ? null : ref.current?.getBoundingClientRect() ?? null)}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <ProfileMark icon={active.icon} picture={active.account?.picture} hex={hex} size="sm" />
          <span className="um-dock__name">{active.name}</span>
          {problem && <span className="um-dock__dot" aria-hidden="true" />}
          <ChevronDown size={9} aria-hidden="true" className="um-dock__chev" />
        </Button>
        {unread !== null && (
          <>
            <span className="um-dock__rule" aria-hidden="true" />
            <UnreadButton profile={active} className="um-dock__mail" />
          </>
        )}
      </div>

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

/** Nothing until there is a second profile to tell apart, or a count to show. */
export function ProfileIsland({ fm = false }) {
  const several = useProfilesStore((s) => s.profiles.length > 1);
  const active = useActiveProfile();
  const unread = useUnread(active.id);
  return several || unread !== null ? <Island fm={fm} active={active} unread={unread} /> : null;
}

/** Says that there is no internet, and on hover or focus what still works. */
export function OfflinePill({ fm = false }) {
  const online = useOnline();
  return (
    <span role="status" className="um-dock__status">
      {!online && (
        <TooltipBtn
          type="button"
          tooltip={DOCK.offlineFact}
          aria-label={`${DOCK.offline}. ${DOCK.offlineFact}`}
          className={cls('um-dock um-dock__offline', fm && 'um-dock--fm')}
        >
          <WifiOff size={13} aria-hidden="true" />
          <span>{DOCK.offline}</span>
        </TooltipBtn>
      )}
    </span>
  );
}

/** Canvas: Focus | Note. */
export function ModeDock({ isDark, onOpenFocus, onOpenNote }) {
  return (
    <>
      <div className="um-dock" role="group" aria-label={DOCK.modes}>
        <FocusModeButton isDark={isDark} onClick={onOpenFocus} />
        <span className="um-dock__rule" aria-hidden="true" />
        <NoteModeButton isDark={isDark} onClick={onOpenNote} />
      </div>
      <OfflinePill />
    </>
  );
}

/**
 * Focus Mode: the way back on the left. The profile goes next to the controls on
 * the right, so this is two items of the toolbar's row.
 */
export function FocusDock({ onExit, settingsOpen = false }) {
  return (
    <>
      <div className="um-dock__left">
        <div className="um-dock um-dock--fm">
          <TooltipBtn
            onClick={onExit}
            className="um-dock__back"
            tooltip={settingsOpen ? null : 'Back to widgets'}
          >
            <ChevronLeft size={13} aria-hidden="true" />
            <span>Widgets</span>
          </TooltipBtn>
        </div>
        <OfflinePill fm />
      </div>
      <div className="um-dock__right">
        <ProfileIsland fm />
      </div>
    </>
  );
}
