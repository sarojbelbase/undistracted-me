/**
 * The popover behind the profile button of the dock and of the toolbar popup:
 * where you are, the other profiles, then "Add profile" and "Manage".
 *
 * Keys: 1 to 9 and the arrows move, Home and End jump, Enter switches, Escape
 * closes.
 *
 * `fm` pins dark tones and the Focus Mode dialog surface.
 * Styling: app/styles/_v5-polish.scss (.um-switch*).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check2, Gear, PlusLg } from '../../icons';
import { Popup } from '../ui/Popup';
import { Button } from '../ui/Button';
import { Divider } from '../ui/Divider';
import { ProfileMark } from '../ui/ProfileMark';
import { UnreadCount } from '../ui/UnreadMail';
import { useProfilesStore } from '../../profiles/useProfilesStore';
import { resolveAccentHex } from '../../constants/accents';
import { mono } from '../../theme/mono';
import { useLook } from '../../hooks/useLook';
import { useIsDarkCanvas } from '../../hooks/useProfileHex';
import { getDialogStyle } from '../FocusMode/theme';
import { profiles as words } from '../settings/copy/profiles';

const { text } = words;
const BACKDROP_Z = 9998;

/**
 * @param {{ anchor: DOMRect, onClose: () => void, onManage: () => void,
 *   status?: import('react').ReactNode, fm?: boolean }} props
 *   `status` is the sync line, for the pages where sync runs
 */
export function ProfileSwitcher({ anchor, onClose, onManage, status = null, fm = false }) {
  const profiles = useProfilesStore((s) => s.profiles);
  const activeId = useProfilesStore((s) => s.activeId);
  const switchTo = useProfilesStore((s) => s.switchTo);
  const look = useLook();
  const isDark = useIsDarkCanvas(fm);
  const active = profiles.find((p) => p.id === activeId) ?? profiles[0];
  const [highlight, setHighlight] = useState(() => profiles.indexOf(active));
  const rows = useRef([]);

  const select = (profile) => {
    onClose();
    switchTo(profile.id);
  };

  // Escape closes from anywhere in the popover, the footer included. Bound with
  // the paint, as in ActionMenu.
  useLayoutEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  // Keys work at once, and focus goes back to the button that opened this.
  useEffect(() => {
    const before = document.activeElement;
    rows.current[highlight]?.focus();
    return () => before?.focus?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const moveTo = (index) => {
    if (!profiles[index]) return;
    setHighlight(index);
    rows.current[index]?.focus();
  };

  const onKeyDown = (e) => {
    const last = profiles.length - 1;
    const target = {
      ArrowDown: highlight === last ? 0 : highlight + 1,
      ArrowUp: highlight === 0 ? last : highlight - 1,
      Home: 0,
      End: last,
    }[e.key] ?? (/^[1-9]$/.test(e.key) ? Number(e.key) - 1 : null);
    if (target === null) return;
    e.preventDefault();
    moveTo(target);
  };

  return (
    <>
      {createPortal(
        <div aria-hidden="true" className="fixed inset-0" style={{ zIndex: BACKDROP_Z }} onClick={onClose} />,
        document.body,
      )}

      <Popup
        anchor={anchor}
        className={`p-0 w-74 max-w-[calc(100vw-20px)]${fm ? ' fm-popup' : ''}`}
        style={fm ? getDialogStyle(look) : undefined}
      >
        <div className="um-switch">
          <div role="radiogroup" aria-label={text.switcher} onKeyDown={onKeyDown} className="um-switch__list">
            {profiles.map((profile, i) => {
              const isActive = profile.id === active.id;
              const hex = mono(resolveAccentHex(profile.color, isDark));
              return (
                <Button
                  variant="bare"
                  key={profile.id}
                  ref={(el) => { rows.current[i] = el; }}
                  role="radio"
                  aria-checked={isActive}
                  tabIndex={i === highlight ? 0 : -1}
                  className={`um-switch__row${isActive ? ' is-active' : ''}${i === highlight ? ' is-hl' : ''}`}
                  style={{ '--profile': hex }}
                  onClick={() => (isActive ? onClose() : select(profile))}
                  onMouseEnter={() => setHighlight(i)}
                >
                  <ProfileMark icon={profile.icon} picture={profile.account?.picture} hex={hex} size="md" />
                  <span className="um-switch__text">
                    <span className="um-switch__name">{profile.name}</span>
                    <span className="um-switch__sub">{profile.account?.email ?? text.noAccount}</span>
                  </span>
                  <UnreadCount profileId={profile.id} />
                  {isActive && <Check2 size={14} aria-hidden="true" className="um-switch__check" />}
                  {!isActive && i < 9 && <kbd className="um-kbd" aria-hidden="true">{i + 1}</kbd>}
                </Button>
              );
            })}
          </div>
          {status && active.account && <div className="um-switch__note">{status}</div>}
          <Divider />
          <div className="um-switch__foot">
            <Button variant="ghost" size="sm" onClick={() => { onClose(); onManage('add'); }}>
              <PlusLg size={10} aria-hidden="true" />
              {words.rows['add-profile'].label}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => { onClose(); onManage(); }}>
              <Gear size={12} aria-hidden="true" />
              {text.manage}
            </Button>
          </div>
        </div>
      </Popup>
    </>
  );
}
