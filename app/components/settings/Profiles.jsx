/**
 * Profiles tab: your Google accounts, each with its own new tab.
 *
 * Every profile is a card with a small picture of its new tab. With only one
 * there is nothing to choose between yet, so the tab shows what a second one is
 * good for, with an example of two.
 */
import { useEffect, useState } from 'react';
import { PencilSquare, PlusLg, Trash } from '../../icons';
import { MAX_PROFILES } from '../../profiles/registry';
import { canAddProfiles, useProfilesStore } from '../../profiles/useProfilesStore';
import { useAgeLabel } from '../../hooks/useAgeLabel';
import { useOnline } from '../../hooks/useOnline';
import { useIsDarkCanvas } from '../../hooks/useProfileHex';
import { useMailStore } from '../../mail/useMailStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { MiniTab } from '../profiles/MiniTab';
import { EXAMPLES } from '../profiles/examples';
import { useInside } from '../profiles/inside';
import { AddProfileDialog, EditProfileDialog, RemoveProfileDialog } from '../profiles/ProfileDialogs';
import { Button } from '../ui/Button';
import { GetExtension } from '../ui/NeedsExtension';
import { IconButton } from '../ui/IconButton';
import { Notice } from '../ui/Notice';
import { ProfileMark } from '../ui/ProfileMark';
import { SegmentedControl } from '../ui/SegmentedControl';
import { SettingsRow, SettingsRows } from '../ui/SettingsRow';
import { SettingsSection } from '../ui/SettingsSection';
import { SyncLine } from '../ui/SyncLine';
import { Toggle } from '../ui/Toggle';
import { UnreadCount } from '../ui/UnreadMail';
import { useSyncLine } from '../../sync/useSyncLine';
import { mono } from '../../theme/mono';
import { colorHex } from './profileVisuals';
import { accounts } from './copy/accounts';
import { profiles as words } from './copy/profiles';
import { rowProps } from './copy/read';
import { useSettingsLock } from './settingsLock';
import { signInWords, useGoogleSignIn } from './useGoogleSignIn';

const { rows, text } = words;
const { pitch } = text;
const add = rows['add-profile'];

/** Whose it is, in the same order everywhere: picture, name, account. */
const Who = ({ icon, picture, hex, name, note }) => (
  <span className="profile-who">
    <ProfileMark icon={icon} picture={picture} hex={hex} size="md" />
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
  const hex = mono(colorHex(profile.color, isDark));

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
            picture={profile.account?.picture}
            hex={hex}
            name={profile.name}
            note={profile.account?.email ?? text.noAccount}
          />
          <UnreadCount profileId={profile.id} />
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
            <Who icon={icon} hex={mono(colorHex(color, isDark))} name={pitch[id].name} note={pitch[id].what} />
          </li>
        ))}
      </ul>
      <div className="profile-pitch__go" data-setting="add-profile">
        {onAdd ? (
          <Button variant="primary" onClick={onAdd}>
            <PlusLg size={11} aria-hidden="true" /> {add.label}
          </Button>
        ) : <GetExtension />}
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
        picture={profile.account?.picture}
        hex={mono(colorHex(profile.color, isDark))}
        name={profile.name}
        note={profile.account?.email ?? text.noAccount}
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

/** What the unread mail rows have to say, and the one thing to do about it. */
function mailNote({ on, busy, online, connected, state, error }) {
  const say = text.mail;
  if (busy) return { tone: 'info', words: say.busy };
  // Signed out, the profile above has its own Sign in button.
  if (!connected) return { tone: 'info', words: say.signInFirst };
  if (state === 'signed_out' || error === 'signed_out') {
    return { tone: 'info', words: say.signInFirst, fix: 'signIn' };
  }
  if (!online) return on || error ? { tone: 'warn', words: on ? say.offlineOn : say.offline } : null;
  if (state === 'no_permission' || error === 'no_permission') {
    return { tone: 'warn', words: say.notAllowed, fix: 'allow' };
  }
  if (error === 'failed') return { tone: 'danger', words: say.failed, fix: 'retry' };
  if (error && error !== 'offline') return { tone: 'danger', words: signInWords(error), fix: 'allow' };
  return null;
}

/** The unread mail count of the profile in use. */
function UnreadMail({ name }) {
  const scope = useSettingsStore((s) => s.mailUnread);
  const activeId = useProfilesStore((s) => s.activeId);
  const state = useMailStore((s) => s.counts[activeId]?.state);
  const { load, turnOn, turnOff, clearError } = useMailStore.getState();
  const mailBusy = useMailStore((s) => s.busy);
  const mailError = useMailStore((s) => s.error);
  const { connected, connecting, signIn } = useGoogleSignIn();
  const online = useOnline();
  const on = scope !== 'off';
  const lock = useSettingsLock();

  useEffect(() => {
    if (on) load();
  }, [on, load]);
  useEffect(() => {
    if (online && mailError === 'offline') clearError();
  }, [online, mailError, clearError]);
  // What was said before signing in (or before this tab) is old.
  useEffect(() => clearError, [connected, clearError]);

  const note = mailNote({
    on,
    busy: mailBusy || connecting,
    online,
    connected,
    state: on ? state : null,
    error: mailError,
  });
  const fixes = {
    signIn: { label: text.signIn, run: signIn },
    allow: { label: text.mail.allow, run: () => turnOn(on ? scope : 'inbox') },
    retry: { label: text.mail.retry, run: () => turnOn(on ? scope : 'inbox') },
  };
  const fix = note?.fix ? fixes[note.fix] : null;

  return (
    <SettingsSection title={name ? text.mail.forProfile(name) : null}>
      <SettingsRows>
        <SettingsRow {...rowProps(rows, 'unread-mail')}>
          <Toggle
            checked={on}
            ariaLabel={rows['unread-mail'].label}
            disabled={mailBusy || (!on && !connected)}
            onChange={(next) => (next ? turnOn('inbox') : turnOff())}
          />
        </SettingsRow>
        <SettingsRow {...rowProps(rows, 'unread-mail-count')} locked={!on && lock(rows['unread-mail-count'])}>
          <SegmentedControl
            inline
            ariaLabel={rows['unread-mail-count'].label}
            options={rows['unread-mail-count'].options}
            value={on ? scope : 'inbox'}
            onChange={(next) => next !== scope && turnOn(next)}
          />
        </SettingsRow>
      </SettingsRows>
      <div role="status" aria-busy={mailBusy || connecting}>
        {note && (
          <Notice
            tone={note.tone}
            action={fix && (
              <Button variant="secondary" size="sm" onClick={fix.run} disabled={mailBusy || connecting}>
                {fix.label}
              </Button>
            )}
          >
            {note.words}
          </Notice>
        )}
      </div>
      <p className="settings-intro">{text.mail.permissionFact}</p>
    </SettingsSection>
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

      <UnreadMail name={several ? byId(activeId)?.name : null} />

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
