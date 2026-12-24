import { ArrowRepeat, CheckCircleFill, ExclamationCircleFill } from '../../icons';
import { useSyncLine } from '../../sync/useSyncLine';

/** One small line: "Synced just now", or what stops sync. */
export function SyncLine() {
  const { text, state, problem } = useSyncLine();
  let Icon = CheckCircleFill;
  if (problem) Icon = ExclamationCircleFill;
  else if (state !== 'idle' && state !== 'syncing') Icon = ArrowRepeat;
  return (
    <span className="um-sync" data-tone={problem ? 'problem' : undefined} role="status">
      <Icon size={11} aria-hidden="true" />
      {text}
    </span>
  );
}
