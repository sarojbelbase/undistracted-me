import { snackbar } from '../../components/ui/Snackbar';
import { removeSub, saveSub } from './subscriptionsStore';

/** Remove a subscription and offer a six second Undo. */
export function removeSubWithUndo(id) {
  const removed = removeSub(id);
  if (!removed) return;
  snackbar(`Removed ${removed.name}.`, { action: 'Undo', onAction: () => saveSub(removed) });
}
