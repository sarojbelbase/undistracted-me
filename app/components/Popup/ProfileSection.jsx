/**
 * The profile row of the toolbar popup. It opens the same switcher as the dock
 * and appears with the second profile. Signing in needs a page that stays open,
 * so "Add profile" and "Manage" go to a new tab.
 */
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from '../../icons';
import { useActiveProfile, useProfilesStore } from "../../profiles/useProfilesStore";
import { profiles as words } from "../settings/copy/profiles";
import { useProfileHex } from "../../hooks/useProfileHex";
import { ProfileMark } from "../ui/ProfileMark";
import { ProfileSwitcher } from "../ProfileSwitcher";
import { Button } from '../ui/Button';

const openSettings = (what) => {
  const tab = what === 'add' ? 'addProfile' : 'profiles';
  chrome.tabs.create({ url: chrome.runtime.getURL(`entries/index.html?open=${tab}`) });
  window.close();
};

export const ProfileSection = () => {
  const profiles = useProfilesStore((s) => s.profiles);
  const active = useActiveProfile();
  const hex = useProfileHex(active.color);

  const rowRef = useRef(null);
  const [anchor, setAnchor] = useState(null);

  // The first paint has no accounts, and nothing else here reads them.
  const several = profiles.length > 1;
  useEffect(() => {
    if (several) useProfilesStore.getState().load();
  }, [several]);

  if (!several) return null;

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
        aria-label={words.text.current(active.name)}
      >
        <ProfileMark icon={active.icon} picture={active.account?.picture} hex={hex} size="md" />
        <span className="popup-profile__label">{words.tab.label.slice(0, -1)}</span>
        <span className="popup-profile__name">{active.name}</span>
        <ChevronDown
          aria-hidden="true"
          className="popup-profile__chevron"
          size={14}
        />
      </Button>
      {anchor && <ProfileSwitcher anchor={anchor} onClose={close} onManage={openSettings} />}
    </>
  );
};
