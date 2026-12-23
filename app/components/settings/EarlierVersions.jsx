/** Go back to a kept version of this profile. What is here now is kept first. */
import { useEffect, useState } from 'react';
import { ClockHistory } from '../../icons';
import { readPoints, restorePoint } from '../../sync/live';
import { syncNow } from '../../sync/engine';
import { AddDialogHeader } from '../ui/AddDialogHeader';
import { ConfirmButton } from '../ui/ConfirmButton';
import { Modal } from '../ui/Modal';
import { SettingsRow } from '../ui/SettingsRow';
import { snackbar } from '../ui/Snackbar';
import { accounts } from './copy/accounts';

const { versions: words, sync } = accounts.text;

const when = (at) =>
  new Date(at).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function EarlierVersions({ onClose }) {
  const [points, setPoints] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    readPoints().then(setPoints).catch(() => setPoints([]));
  }, []);

  const goBack = async (at) => {
    setBusy(true);
    const done = await restorePoint(at).catch(() => false);
    if (done) syncNow();
    snackbar(done ? words.done : sync.failed);
    onClose();
  };

  return (
    <Modal onClose={onClose} ariaLabel={words.title} style={{ width: 400, maxWidth: 'calc(100vw - 32px)' }}>
      <AddDialogHeader
        icon={<ClockHistory size={15} color="var(--w-accent-fg)" />}
        title={words.title}
        subtitle={words.subtitle}
        onClose={onClose}
      />
      <div className="profile-dialog">
        {points?.length === 0 && <p className="profile-dialog__text">{words.empty}</p>}
        {points?.length > 0 && (
          <div className="settings-rows">
            {points.map(({ at, reason }) => (
              <SettingsRow key={at} label={when(at)} description={words.reasons[reason]}>
                <ConfirmButton
                  variant="secondary"
                  size="sm"
                  label={words.restoreAria(when(at))}
                  disabled={busy}
                  onConfirm={() => goBack(at)}
                >
                  {words.restore}
                </ConfirmButton>
              </SettingsRow>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
