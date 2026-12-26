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
import { useMailStore, useUnread } from "../../mail/useMailStore";
import { useSettingsStore } from "../../store/useSettingsStore";
import { UnreadButton } from "../ui/UnreadMail";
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

  const several = profiles.length > 1;
  const countsMail = useSettingsStore((s) => s.mailUnread !== "off");
  const unread = useUnread(active.id);

  // The first paint has no accounts, and nothing else here reads them.
  useEffect(() => {
    if (several || countsMail) useProfilesStore.getState().load();
  }, [several, countsMail]);
  useEffect(() => {
    if (!several && !countsMail) return;
    const { load, refresh } = useMailStore.getState();
    load().then(() => refresh()).catch(() => {});
  }, [several, countsMail]);

  if (!several && unread === null) return null;

  const open = () => {
    const rect = rowRef.current?.getBoundingClientRect();
    setAnchor(rect ?? null);
  };
  const close = () => setAnchor(null);

  return (
    <>
      <div className="popup-who popup-section">
        <Button variant="bare"
          ref={rowRef}
          type="button"
          className="popup-profile"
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
        <UnreadButton profile={active} className="popup-mail" />
      </div>
      {anchor && <ProfileSwitcher anchor={anchor} onClose={close} onManage={openSettings} />}
    </>
  );
};
