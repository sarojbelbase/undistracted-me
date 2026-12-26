import { PANEL } from '../../constants/copy';
import { EMPTY_STATES } from '../../constants/emptyStates';
import { useAgeLabel } from '../../hooks/useAgeLabel';
import { tryAgain } from '../../utilities/online';
import { Button } from './Button';
import { EmptyState } from './EmptyState';

/**
 * NoInternet: what anything that needs the internet shows while there is none
 * and nothing is saved from before. With something saved, show that and put an
 * OfflineMark where its age goes.
 *
 * Props: `text` when a plainer line fits the place, `onRetry` for a dialog (a
 * widget card has no button, it loads by itself), `compact` for a 1x1 card, and
 * size, fill and row as in EmptyState.
 */
export const NoInternet = ({ text = EMPTY_STATES.offline.text, compact = false, onRetry, ...rest }) => (
  <EmptyState
    title={EMPTY_STATES.offline.title}
    text={compact ? undefined : text}
    action={onRetry ? (
      <Button variant="soft" size="sm" onClick={() => tryAgain().then((back) => back && onRetry())}>
        {PANEL.retry}
      </Button>
    ) : undefined}
    {...rest}
  />
);

/**
 * How old the saved data is, shown in place of its usual age while there is no
 * internet. The sign that says so is the one at the top (ModeDock OfflinePill),
 * so a card carries no icon of its own.
 */
export const OfflineMark = ({ at, className = '' }) => {
  const age = useAgeLabel(at);
  if (!age) return null;
  const label = `No internet. Last updated ${age}`;
  return (
    <span className={`um-offline-mark ${className}`} role="img" aria-label={label} title={label}>
      <span aria-hidden="true">{age}</span>
    </span>
  );
};
