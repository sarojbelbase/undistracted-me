/** What the menu of an event row can do, wherever the row is drawn. */
import { Pin, PinFill } from '../../icons';

export function openExternal(url) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

/** The countdown pin as an ActionMenu item. */
export function pinItem({ onPin, pinned, pinnedElsewhere, pinLabel, pinElsewhereLabel, unpinLabel = 'Unpin' }) {
  if (pinned) return { label: unpinLabel, icon: <PinFill size={13} />, onSelect: onPin };
  if (pinnedElsewhere) {
    return { label: pinElsewhereLabel, icon: <PinFill size={13} style={{ color: 'var(--w-ink-5)' }} />, onSelect: onPin };
  }
  return { label: pinLabel, icon: <Pin size={13} />, onSelect: onPin };
}
