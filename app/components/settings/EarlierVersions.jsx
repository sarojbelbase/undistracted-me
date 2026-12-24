/** Go back to a kept version of this profile. What is here now is kept first. */
import { useEffect, useState } from 'react';
import { ClockHistory } from '../../icons';
import { readPoints, restorePoint } from '../../sync/live';
import { syncNow } from '../../sync/engine';
import { ConfirmButton } from '../ui/ConfirmButton';
import { SettingsRow, SettingsRows } from '../ui/SettingsRow';
import { snackbar } from '../ui/Snackbar';
import { StepDialog } from '../ui/StepDialog';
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
    <StepDialog
      icon={<ClockHistory size={15} color="var(--w-accent-fg)" />}
      title={words.title}
      subtitle={words.subtitle}
      onClose={onClose}
    >
      {points?.length === 0 && <p className="settings-intro">{words.empty}</p>}
      {points?.length > 0 && (
        <SettingsRows>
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
        </SettingsRows>
      )}
    </StepDialog>
  );
}
