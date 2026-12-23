/** The dialogs of the Profiles feature: add, edit, remove and "another account". */
import { useEffect, useRef, useState } from 'react';
import { ArrowRepeat } from '../../icons';
import { GoogleIcon } from '../../assets/brand/icons';
import { ProfilesIcon } from '../../assets/svg/ProfilesIcon';
import { BUTTONS } from '../../constants/copy';
import { useProfileHex } from '../../hooks/useProfileHex';
import { useActiveProfile, useProfilesStore } from '../../profiles/useProfilesStore';
import { useGoogleAccountStore } from '../../store/useGoogleAccountStore';
import { AddDialogHeader } from '../ui/AddDialogHeader';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { ProfileTile } from '../ui/ProfileTile';
import { ProfileIcon } from '../settings/profileVisuals';
import { accounts } from '../settings/copy/accounts';
import { profiles as words } from '../settings/copy/profiles';
import { ProfileFields } from './ProfileFields';

const { rows, text } = words;
const errors = accounts.text.signInError;

const Dialog = ({ label, icon, title, subtitle, onClose, children }) => (
  <Modal
    onClose={onClose}
    ariaLabel={label ?? title}
    style={{ width: 372, maxWidth: 'calc(100vw - 32px)' }}
  >
    <AddDialogHeader icon={icon} title={title} subtitle={subtitle} onClose={onClose} />
    <div className="profile-dialog">{children}</div>
  </Modal>
);

const headerIcon = <ProfilesIcon size={15} color="var(--w-accent-fg)" />;
const Problem = ({ children }) => <p role="alert" className="settings-row__error profile-dialog__text">{children}</p>;

/** "Already yours": the account that was signed in to has a profile here. */
function Existing({ profile, email, onClose }) {
  const switchTo = useProfilesStore((s) => s.switchTo);
  const activeId = useProfilesStore((s) => s.activeId);
  const hex = useProfileHex(profile.color);
  return (
    <Dialog icon={headerIcon} title={text.existing.title} onClose={onClose}>
      <div className="profile-dialog__who">
        <ProfileTile icon={profile.icon} hex={hex} size="md" active />
        <p className="profile-dialog__text">{text.existing.text(email, profile.name)}</p>
      </div>
      <div className="profile-dialog__foot">
        <Button variant="ghost" onClick={onClose}>{BUTTONS.cancel}</Button>
        {profile.id !== activeId && (
          <Button variant="primary" onClick={() => switchTo(profile.id)}>{text.switchTo(profile.name)}</Button>
        )}
      </div>
    </Dialog>
  );
}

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
    setStep('waiting');
    setError(null);
    const result = await ask();
    if (!open.current) return;
    if (result.error) {
      setError(errors[result.error] ?? errors.other);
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
    const adding = step === 'adding';
    const ready = !!draft.name.trim() && !adding;
    const save = async () => {
      if (!ready) return;
      setStep('adding');
      setError(null);
      const done = await add({ ...draft, name: draft.name.trim() }).catch(() => false);
      if (!done && open.current) {
        setError(text.failed);
        setStep('name');
      }
    };
    return (
      <Dialog
        label={rows['add-profile'].label}
        icon={<ProfileIcon name={draft.icon} size={15} color="var(--w-accent-fg)" />}
        title={text.add.nameIt}
        subtitle={draft.account.email}
        onClose={onClose}
      >
        <ProfileFields look={draft} onChange={setDraft} onEnter={save} />
        {error && <Problem>{error}</Problem>}
        <div className="profile-dialog__foot">
          <Button variant="ghost" onClick={onClose} disabled={adding}>{BUTTONS.cancel}</Button>
          <Button variant="primary" onClick={save} disabled={!ready}>
            {adding ? text.add.adding : text.add.done}
          </Button>
        </div>
      </Dialog>
    );
  }

  const waiting = step === 'waiting';
  return (
    <Dialog icon={headerIcon} title={rows['add-profile'].label} subtitle={rows['add-profile'].hint} onClose={onClose}>
      <p className="profile-dialog__text">{waiting && !signIn ? text.add.busyHint : text.add.fact}</p>
      {error && <Problem>{error}</Problem>}
      <Button
        variant="secondary"
        className="profile-dialog__google"
        onClick={() => run(signInToAdd)}
        disabled={waiting}
      >
        {waiting ? <ArrowRepeat size={14} className="animate-spin" aria-hidden="true" /> : <GoogleIcon size={14} />}
        {waiting ? text.add.busy : text.add.action}
      </Button>
    </Dialog>
  );
}

export function EditProfileDialog({ profile, onClose }) {
  const edit = useProfilesStore((s) => s.edit);
  const [look, setLook] = useState({ name: profile.name, color: profile.color, icon: profile.icon });
  const ready = !!look.name.trim();
  const save = () => {
    if (!ready) return;
    edit(profile.id, { ...look, name: look.name.trim() });
    onClose();
  };
  return (
    <Dialog
      icon={<ProfileIcon name={look.icon} size={15} color="var(--w-accent-fg)" />}
      title={text.edit.title}
      subtitle={profile.account?.email}
      onClose={onClose}
    >
      <ProfileFields look={look} onChange={setLook} onEnter={save} />
      <div className="profile-dialog__foot">
        <Button variant="ghost" onClick={onClose}>{BUTTONS.cancel}</Button>
        <Button variant="primary" onClick={save} disabled={!ready}>{BUTTONS.save}</Button>
      </div>
    </Dialog>
  );
}

export function RemoveProfileDialog({ profile, onClose }) {
  const remove = useProfilesStore((s) => s.remove);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const confirm = async () => {
    setBusy(true);
    const done = await remove(profile.id).catch(() => false);
    if (done) onClose();
    else {
      setBusy(false);
      setFailed(true);
    }
  };
  return (
    <Dialog
      icon={<ProfileIcon name={profile.icon} size={15} color="var(--w-accent-fg)" />}
      title={text.remove.title(profile.name)}
      subtitle={profile.account?.email}
      onClose={onClose}
    >
      <p className="profile-dialog__text">{text.remove.fact}</p>
      {failed && <Problem>{text.failed}</Problem>}
      <div className="profile-dialog__foot">
        <Button variant="ghost" onClick={onClose} disabled={busy}>{BUTTONS.cancel}</Button>
        <Button variant="danger" onClick={confirm} disabled={busy}>{text.remove.label}</Button>
      </div>
    </Dialog>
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
    <Dialog icon={headerIcon} title={text.other.title} onClose={dismiss}>
      <p className="profile-dialog__text">
        {text.other.text(profile.name, profile.account?.email, other.account.email)}
      </p>
      <div className="profile-dialog__foot">
        <Button variant="secondary" onClick={useOther}>{text.other.use(profile.name)}</Button>
        <Button variant="primary" onClick={() => setAdding(true)}>{text.other.add}</Button>
      </div>
    </Dialog>
  );
}
