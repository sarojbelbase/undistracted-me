/**
 * What a lazy panel (see app/widgets/lazyPanel.js) shows when it has nothing to
 * show yet, or could not load: never an empty box.
 */
import { useContext } from 'react';
import { ExclamationTriangleFill } from '../../icons';
import { PANEL } from '../../constants/copy';
import { useOnline } from '../../hooks/useOnline';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { NoInternet } from './NoInternet';
import { DialogBody, DialogContext, DialogShell } from './StepDialog';

/** Three quiet rows inside a dialog. They wait a moment, so a quick load never flashes. */
export const PanelLoading = () => (
  <DialogBody>
    <div className="panel-loading" role="status" aria-label={PANEL.loading}>
      <span /><span /><span />
    </div>
  </DialogBody>
);

/** `onClose` is there when the panel that failed was a whole dialog. */
export function PanelProblem({ onRetry, onClose }) {
  const inDialog = useContext(DialogContext);
  const online = useOnline();
  const what = online ? (
    <EmptyState
      icon={<ExclamationTriangleFill size={20} />}
      title={PANEL.title}
      text={PANEL.text}
      action={<Button variant="soft" size="sm" onClick={onRetry}>{PANEL.retry}</Button>}
    />
  ) : <NoInternet onRetry={onRetry} />;
  if (inDialog) return <DialogBody>{what}</DialogBody>;
  if (!onClose) return what;
  return (
    <DialogShell icon={<ExclamationTriangleFill size={14} />} title={PANEL.title} onClose={onClose}>
      <DialogBody>{what}</DialogBody>
    </DialogShell>
  );
}
