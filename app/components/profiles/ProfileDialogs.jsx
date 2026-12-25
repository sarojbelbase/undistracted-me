/** The dialogs of the Profiles feature: add, edit, remove and "another account". */
import { askDataConsent } from '../../utilities/dataConsent';
import { useEffect, useRef, useState } from 'react';
import { ArrowRepeat, CheckLg, CloudFill, Trash } from '../../icons';
import { GoogleIcon } from '../../assets/brand/icons';
import { ProfilesIcon } from '../../assets/svg/ProfilesIcon';
import { BUTTONS } from '../../constants/copy';
import { useProfileHex } from '../../hooks/useProfileHex';
import { useActiveProfile, useProfilesStore } from '../../profiles/useProfilesStore';
import { useGoogleAccountStore } from '../../store/useGoogleAccountStore';
import { Button } from '../ui/Button';
import { ProfileMark } from '../ui/ProfileMark';
import { StepDialog } from '../ui/StepDialog';
import { ProfileIcon } from '../settings/profileVisuals';
import { profiles as words } from '../settings/copy/profiles';
import { readyToSignIn, signInWords } from '../settings/useGoogleSignIn';
import { ProfileFields } from './ProfileFields';

const { rows, text } = words;

const headerIcon = <ProfilesIcon size={15} color="var(--w-accent-fg)" />;
const profileIcon = (name) => <ProfileIcon name={name} size={15} color="var(--w-accent-fg)" />;

/** Who this is about, then what is said about them. */
function About({ profile, children }) {
  const hex = useProfileHex(profile.color);
  return (
    <div className="profile-about">
      <ProfileMark icon={profile.icon} picture={profile.account?.picture} hex={hex} size="lg" />
      <div className="profile-about__text">{children}</div>
    </div>
  );
}

const Points = ({ items }) => (
  <ul className="profile-points">
    {items.filter(Boolean).map(({ id, icon, line }) => (
      <li key={id}><span aria-hidden="true">{icon}</span>{line}</li>
    ))}
  </ul>
);

/** "Already yours": the account that was signed in to has a profile here. */
function Existing({ profile, email, onClose }) {
  const switchTo = useProfilesStore((s) => s.switchTo);
  const activeId = useProfilesStore((s) => s.activeId);
  const here = profile.id === activeId;
  return (
    <StepDialog
      icon={headerIcon}
      title={text.existing.title}
      onClose={onClose}
      submit={here ? undefined : text.switchTo(profile.name)}
      onSubmit={() => switchTo(profile.id)}
    >
      <About profile={profile}><p>{text.existing.text(email, profile.name)}</p></About>
    </StepDialog>
  );
}

const POINTS = Object.entries(text.add.points).map(([id, line]) => ({ id, line, icon: <CheckLg size={11} /> }));

/**
 * Sign in, name it, done.
 * `signIn` skips the first step: the account is there already.
 */
export function AddProfileDialog({ signIn = null, onClose }) {
  const signInToAdd = useProfilesStore((s) => s.signInToAdd);
  const draftFor = useProfilesStore((s) => s.draftFor);
  const add = useProfilesStore((s) => s.add);
  const [step, setStep] = useState(signIn ? 'waiting' : 'start');
  const [error, setError] = useState(null);
  const [draft, setDraft] = useState(null);
  const [existing, setExisting] = useState(null);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);

  const run = async (ask) => {
    const consent = askDataConsent('authenticationInfo'); // while the click is fresh
    setStep('waiting');
    setError(null);
    let result = { error: 'canceled' };
    if (consent === true || (await consent)) {
      result = (await readyToSignIn()) ? await ask() : { error: 'offline' };
    }
    if (!open.current) return;
    if (result.error) {
      setError(signInWords(result.error));
      setStep('start');
    } else if (result.existing) {
      setExisting({ profile: result.existing, email: result.existing.account?.email });
    } else {
      setDraft(result.draft);
      setStep('name');
    }
  };

  useEffect(() => {
    if (signIn) run(() => draftFor(signIn));
    // Only for the sign-in the dialog was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (existing) return <Existing {...existing} onClose={onClose} />;

  if (step === 'name' || step === 'adding') {
    const save = async () => {
      setStep('adding');
      setError(null);
      const done = await add({ ...draft, name: draft.name.trim() }).catch(() => false);
      if (!done && open.current) {
        setError(text.failed);
        setStep('name');
      }
    };
    return (
      <StepDialog
        icon={profileIcon(draft.icon)}
        title={text.add.nameIt}
        subtitle={draft.account.email}
        ariaLabel={rows['add-profile'].label}
        submit={text.add.done}
        onSubmit={save}
        valid={!!draft.name.trim()}
        busy={step === 'adding'}
        busyLabel={text.add.adding}
        error={error}
        onClose={onClose}
        steps={[{ id: 'look', label: text.add.nameIt, content: <ProfileFields look={draft} account={draft.account} onChange={setDraft} /> }]}
      />
    );
  }

  // Both returns are the same dialog on screen: it stays open and changes what it asks.
  const waiting = step === 'waiting';
  return (
    <StepDialog
      icon={headerIcon}
      title={rows['add-profile'].label}
      subtitle={waiting && !signIn ? text.add.busyHint : text.add.subtitle}
      submit={waiting ? (
        <><ArrowRepeat size={13} className="animate-spin" aria-hidden="true" /> {text.add.busy}</>
      ) : (
        <><GoogleIcon size={14} /> {text.add.action}</>
      )}
      onSubmit={() => { if (!waiting) run(signInToAdd); }}
      error={error}
      onClose={onClose}
    >
      <Points items={POINTS} />
    </StepDialog>
  );
}

export function EditProfileDialog({ profile, onClose }) {
  const edit = useProfilesStore((s) => s.edit);
  const [look, setLook] = useState({ name: profile.name, color: profile.color, icon: profile.icon });
  const save = () => {
    edit(profile.id, { ...look, name: look.name.trim() });
    onClose();
  };
  return (
    <StepDialog
      icon={profileIcon(look.icon)}
      title={text.edit.title}
      subtitle={profile.account?.email ?? text.noAccount}
      submit={BUTTONS.save}
      onSubmit={save}
      valid={!!look.name.trim()}
      dirty={Object.keys(look).some((key) => look[key] !== profile[key])}
      onClose={onClose}
    >
      <ProfileFields look={look} account={profile.account} onChange={setLook} />
    </StepDialog>
  );
}

export function RemoveProfileDialog({ profile, onClose }) {
  const remove = useProfilesStore((s) => s.remove);
  const active = useActiveProfile();
  const home = useProfilesStore((s) => s.profiles.find((p) => p.home));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const confirm = async () => {
    setBusy(true);
    setFailed(false);
    const done = await remove(profile.id).catch(() => false);
    if (done) onClose();
    else {
      setBusy(false);
      setFailed(true);
    }
  };
  return (
    <StepDialog
      icon={profileIcon(profile.icon)}
      title={text.remove.title(profile.name)}
      subtitle={profile.account?.email}
      submit={text.remove.action}
      onSubmit={confirm}
      busy={busy}
      danger
      error={failed ? text.failed : undefined}
      onClose={onClose}
    >
      <Points
        items={[
          { id: 'gone', icon: <Trash size={12} />, line: text.remove.goneFact },
          { id: 'kept', icon: <CloudFill size={12} />, line: text.remove.keptFact },
          profile.id === active.id && home && {
            id: 'back', icon: <ProfileIcon name={home.icon} size={12} color="currentColor" />, line: text.remove.backFact(home.name),
          },
        ]}
      />
    </StepDialog>
  );
}

/** Signed in for this profile, but with an account it does not belong to. */
export function OtherAccountDialog() {
  const other = useGoogleAccountStore((s) => s.other);
  const dismiss = useGoogleAccountStore((s) => s.dismissOther);
  const useOther = useGoogleAccountStore((s) => s.useOther);
  const profile = useActiveProfile();
  const [adding, setAdding] = useState(false);
  if (!other) return null;
  if (other.existing) return <Existing profile={other.existing} email={other.account.email} onClose={dismiss} />;
  if (adding) return <AddProfileDialog signIn={other} onClose={dismiss} />;
  return (
    <StepDialog
      icon={headerIcon}
      title={text.other.title}
      submit={text.other.add}
      onSubmit={() => setAdding(true)}
      extra={<Button variant="secondary" onClick={useOther}>{text.other.use(profile.name)}</Button>}
      onClose={dismiss}
    >
      <About profile={profile}>
        <p>{text.other.text(profile.name, profile.account?.email, other.account.email)}</p>
        <p>{text.other.question}</p>
      </About>
    </StepDialog>
  );
}
