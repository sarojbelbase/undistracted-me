/**
 * Profiles tab: your Google accounts, each with its own new tab.
 *
 * Every profile is a card with a small picture of its new tab. With only one
 * there is nothing to choose between yet, so the tab shows what a second one is
 * good for, with an example of two.
 */
import { useState } from 'react';
import { ArrowUpRight, PencilSquare, PlusLg, Trash } from '../../icons';
import { CHROME_STORE_URL } from '../../constants/urls';
import { MAX_PROFILES } from '../../profiles/registry';
import { canAddProfiles, useProfilesStore } from '../../profiles/useProfilesStore';
import { useAgeLabel } from '../../hooks/useAgeLabel';
import { useIsDarkCanvas } from '../../hooks/useProfileHex';
import { MiniTab } from '../profiles/MiniTab';
import { EXAMPLES } from '../profiles/examples';
import { useInside } from '../profiles/inside';
import { AddProfileDialog, EditProfileDialog, RemoveProfileDialog } from '../profiles/ProfileDialogs';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { Notice } from '../ui/Notice';
import { ProfileTile } from '../ui/ProfileTile';
import { SettingsSection } from '../ui/SettingsSection';
import { SyncLine } from '../ui/SyncLine';
import { useSyncLine } from '../../sync/useSyncLine';
import { colorHex } from './profileVisuals';
import { accounts } from './copy/accounts';
import { profiles as words } from './copy/profiles';
import { useGoogleSignIn } from './useGoogleSignIn';

const { rows, text } = words;
const { pitch } = text;
const add = rows['add-profile'];

/** Whose it is, in the same order everywhere: picture, name, account. */
const Who = ({ icon, hex, name, note, active = false }) => (
  <span className="profile-who">
    <ProfileTile icon={icon} hex={hex} size="md" active={active} />
    <span className="profile-who__text">
      <span className="settings-row__label profile-who__line">{name}</span>
      <span className="settings-row__desc profile-who__line">{note}</span>
    </span>
  </span>
);

/** When a profile that is not in use last synced. It syncs again once it is. */
function LastSynced({ at }) {
  const age = useAgeLabel(at);
  return at ? text.lastSynced(age) : text.neverSynced;
}

function SyncState({ profile, inside, isActive }) {
  if (!profile.account) return <span className="um-sync">{accounts.text.sync.off}</span>;
  if (isActive) return <SyncLine />;
  return <span className="um-sync">{inside && <LastSynced at={inside.syncedAt} />}</span>;
}

function ProfileCard({ profile, inside, isActive, isDark, onEdit, onRemove }) {
  const switchTo = useProfilesStore((s) => s.switchTo);
  const switching = useProfilesStore((s) => s.switchingTo !== null);
  const { connected, connecting, signIn } = useGoogleSignIn();
  const { state } = useSyncLine();
  const needsSignIn = isActive && (!connected || state === 'signed_out' || state === 'no_access');
  const hex = colorHex(profile.color, isDark);

  return (
    <li
      className="profile-card"
      data-active={isActive || undefined}
      aria-current={isActive || undefined}
      style={{ '--profile': hex }}
    >
      {inside ? <MiniTab look={inside.look} map={inside.map} /> : <div className="mini-tab" />}
      <div className="profile-card__body">
        <div className="profile-card__top">
          <Who
            icon={profile.icon}
            hex={hex}
            name={profile.name}
            note={profile.account?.email ?? text.noAccount}
            active={isActive}
          />
          {isActive && <span className="profile-card__now">{text.inUse}</span>}
        </div>
        <p className="profile-card__facts">
          <span>{inside ? text.inside(inside) : '\u00a0'}</span>
          <SyncState profile={profile} inside={inside} isActive={isActive} />
        </p>
        <div className="profile-card__foot">
          {needsSignIn && (
            <Button variant="secondary" size="sm" onClick={signIn} disabled={connecting}>{text.signIn}</Button>
          )}
          {!isActive && (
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
          <span className="profile-card__tools">
            <IconButton size="sm" label={text.edit.aria(profile.name)} onClick={onEdit}>
              <PencilSquare size={13} />
            </IconButton>
            {!profile.home && (
              <IconButton size="sm" label={text.remove.aria(profile.name)} onClick={onRemove}>
                <Trash size={13} />
              </IconButton>
            )}
          </span>
        </div>
      </div>
    </li>
  );
}

/** Two new tabs side by side: the idea in one look. */
function Pitch({ isDark, onAdd }) {
  return (
    <section className="profile-pitch" aria-labelledby="profile-pitch-title">
      <h3 id="profile-pitch-title" className="w-heading profile-pitch__title">{pitch.headline}</h3>
      <p className="settings-intro">{pitch.text}</p>
      <ul className="profile-pitch__pair" aria-label={pitch.examples}>
        {EXAMPLES.map(({ id, icon, color, look, map }) => (
          <li key={id}>
            <MiniTab look={look} map={map} />
            <Who icon={icon} hex={colorHex(color, isDark)} name={pitch[id].name} note={pitch[id].what} />
          </li>
        ))}
      </ul>
      <div className="profile-pitch__go" data-setting="add-profile">
        {onAdd ? (
          <Button variant="primary" onClick={onAdd}>
            <PlusLg size={11} aria-hidden="true" /> {add.label}
          </Button>
        ) : (
          <a className="um-btn um-btn--primary um-btn--md" href={CHROME_STORE_URL} target="_blank" rel="noopener noreferrer">
            {pitch.getExtension} <ArrowUpRight size={11} aria-hidden="true" />
          </a>
        )}
        <p className="settings-intro">{onAdd ? add.hint : pitch.webFact}</p>
      </div>
    </section>
  );
}

/** The only profile, under the example. */
function OwnProfile({ profile, isDark, onEdit }) {
  const { connected, connecting, signIn } = useGoogleSignIn();
  const signedIn = connected && profile.account;
  return (
    <div className="profile-card profile-own">
      <Who
        icon={profile.icon}
        hex={colorHex(profile.color, isDark)}
        name={profile.name}
        note={profile.account?.email ?? text.noAccount}
        active
      />
      <span className="profile-card__tools">
        {signedIn && canAddProfiles() && <SyncLine />}
        {!signedIn && (
          <Button variant="secondary" size="sm" onClick={signIn} disabled={connecting}>{text.signIn}</Button>
        )}
        <IconButton size="sm" label={text.edit.aria(profile.name)} onClick={onEdit}>
          <PencilSquare size={13} />
        </IconButton>
      </span>
    </div>
  );
}

export const Profiles = () => {
  const profiles = useProfilesStore((s) => s.profiles);
  const activeId = useProfilesStore((s) => s.activeId);
  const failed = useProfilesStore((s) => s.error !== null);
  const { error: signInFailed } = useGoogleSignIn();
  const isDark = useIsDarkCanvas();
  const [dialog, setDialog] = useState(null); // 'add' | { edit: id } | { remove: id }
  const close = () => setDialog(null);
  const byId = (id) => id && profiles.find((p) => p.id === id);
  const editing = byId(dialog?.edit);
  const removing = byId(dialog?.remove);
  const several = profiles.length > 1;

  return (
    <div className="settings-stack">
      {(failed || signInFailed) && (
        <Notice tone="danger" role="alert">{failed ? text.failed : signInFailed}</Notice>
      )}
      {several ? (
        <Cards
          profiles={profiles}
          activeId={activeId}
          isDark={isDark}
          onDialog={setDialog}
        />
      ) : (
        <>
          <Pitch isDark={isDark} onAdd={canAddProfiles() ? () => setDialog('add') : null} />
          <SettingsSection title={pitch.yours}>
            <OwnProfile profile={profiles[0]} isDark={isDark} onEdit={() => setDialog({ edit: profiles[0].id })} />
          </SettingsSection>
        </>
      )}

      {dialog === 'add' && <AddProfileDialog onClose={close} />}
      {editing && <EditProfileDialog profile={editing} onClose={close} />}
      {removing && <RemoveProfileDialog profile={removing} onClose={close} />}
    </div>
  );
};

function Cards({ profiles, activeId, isDark, onDialog }) {
  const inside = useInside(profiles, activeId);
  const full = profiles.length >= MAX_PROFILES;
  return (
    <SettingsSection>
      <p className="settings-intro">{text.intro}</p>
      <ul className="profile-cards">
        {profiles.map((profile) => (
          <ProfileCard
            key={profile.id}
            profile={profile}
            inside={inside[profile.id]}
            isActive={profile.id === activeId}
            isDark={isDark}
            onEdit={() => onDialog({ edit: profile.id })}
            onRemove={() => onDialog({ remove: profile.id })}
          />
        ))}
        {!full && canAddProfiles() && (
          <li data-setting="add-profile">
            <Button variant="bare" className="profile-card profile-card--add" onClick={() => onDialog('add')}>
              <span className="profile-card__plus"><PlusLg size={14} aria-hidden="true" /></span>
              <span className="settings-row__label">{add.label}</span>
              <span className="settings-row__desc">{add.hint}</span>
            </Button>
          </li>
        )}
      </ul>
      <p className="settings-intro">{full ? text.limit(MAX_PROFILES) : text.sharedFact}</p>
    </SettingsSection>
  );
}
