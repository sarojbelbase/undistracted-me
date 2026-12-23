/**
 * Profiles tab: your Google accounts, each with its own new tab.
 * The one in use says how sync is doing, the others can be switched to.
 */
import { useState } from 'react';
import { Pencil, PlusLg, Trash } from '../../icons';
import { MAX_PROFILES } from '../../profiles/registry';
import { canAddProfiles, useProfilesStore } from '../../profiles/useProfilesStore';
import { useGoogleAccountStore } from '../../store/useGoogleAccountStore';
import { useIsDarkCanvas } from '../../hooks/useProfileHex';
import { AddProfileDialog, EditProfileDialog, RemoveProfileDialog } from '../profiles/ProfileDialogs';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { ProfileTile } from '../ui/ProfileTile';
import { RowActions } from '../ui/RowActions';
import { SettingsSection } from '../ui/SettingsSection';
import { SyncLine } from '../ui/SyncLine';
import { useSyncLine } from '../../sync/useSyncLine';
import { colorHex } from './profileVisuals';
import { accounts } from './copy/accounts';
import { profiles as words } from './copy/profiles';

const { rows, text } = words;
const { signInError } = accounts.text;

function ProfileRow({ profile, isActive, isDark, onEdit, onRemove }) {
  const switchTo = useProfilesStore((s) => s.switchTo);
  const switching = useProfilesStore((s) => s.switchingTo !== null);
  const connect = useGoogleAccountStore((s) => s.connect);
  const connecting = useGoogleAccountStore((s) => s.connecting);
  const connected = useGoogleAccountStore((s) => s.connected);
  const { state } = useSyncLine();
  const needsSignIn = isActive && (!connected || state === 'signed_out' || state === 'no_access');

  return (
    <li className={`group settings-profile-row${isActive ? ' settings-profile-row--active' : ''}`}
      style={{ '--profile': colorHex(profile.color, isDark) }}
    >
      <ProfileTile icon={profile.icon} hex={colorHex(profile.color, isDark)} size="md" active={isActive} />
      <span className="settings-profile-row__text">
        <span className="settings-row__label settings-profile-row__name">{profile.name}</span>
        <span className="settings-row__desc settings-profile-row__name">
          {profile.account?.email ?? text.noAccount}
        </span>
        {isActive && profile.account && canAddProfiles() && <SyncLine />}
      </span>
      {needsSignIn && (
        <Button variant="secondary" size="sm" onClick={connect} disabled={connecting}>{text.signIn}</Button>
      )}
      {isActive ? (
        <span className="w-micro settings-tag">{text.inUse}</span>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          aria-label={text.switchTo(profile.name)}
          disabled={switching}
          onClick={() => switchTo(profile.id)}
        >
          {text.switch}
        </Button>
      )}
      <RowActions
        primary={{ label: text.edit.aria(profile.name), icon: <Pencil size={13} />, onClick: onEdit }}
        items={profile.home ? [] : [
          { label: text.remove.label, icon: <Trash size={13} />, danger: true, onSelect: onRemove },
        ]}
      />
    </li>
  );
}

export const Profiles = () => {
  const profiles = useProfilesStore((s) => s.profiles);
  const activeId = useProfilesStore((s) => s.activeId);
  const failed = useProfilesStore((s) => s.error !== null);
  const signInFailed = useGoogleAccountStore((s) => s.error);
  const isDark = useIsDarkCanvas();
  const [dialog, setDialog] = useState(null); // 'add' | { edit: id } | { remove: id }
  const close = () => setDialog(null);
  const byId = (id) => id && profiles.find((p) => p.id === id);
  const editing = byId(dialog?.edit);
  const removing = byId(dialog?.remove);
  const canAdd = canAddProfiles() && profiles.length < MAX_PROFILES;

  return (
    <div className="settings-stack">
      <SettingsSection>
        <p className="settings-intro">{text.intro}</p>
        {failed && <Notice tone="danger" role="alert">{text.failed}</Notice>}
        {signInFailed && (
          <Notice tone="danger" role="alert">{signInError[signInFailed] ?? signInError.other}</Notice>
        )}
        <ul className="settings-profile-list">
          {profiles.map((profile) => (
            <ProfileRow
              key={profile.id}
              profile={profile}
              isActive={profile.id === activeId}
              isDark={isDark}
              onEdit={() => setDialog({ edit: profile.id })}
              onRemove={() => setDialog({ remove: profile.id })}
            />
          ))}
        </ul>
        <div data-setting="add-profile">
          {canAdd ? (
            <Button variant="secondary" size="sm" onClick={() => setDialog('add')}>
              <PlusLg size={10} aria-hidden="true" /> {rows['add-profile'].label}
            </Button>
          ) : (
            <p className="settings-intro">{canAddProfiles() ? text.limit(MAX_PROFILES) : text.webFact}</p>
          )}
        </div>
      </SettingsSection>

      {dialog === 'add' && <AddProfileDialog onClose={close} />}
      {editing && <EditProfileDialog profile={editing} onClose={close} />}
      {removing && <RemoveProfileDialog profile={removing} onClose={close} />}
    </div>
  );
};
