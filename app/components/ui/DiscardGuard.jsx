/**
 * Unsaved changes are never dropped silently. Give every way out of a dialog to
 * `close` (Escape, the backdrop, ✕, Cancel) or `leave(then)` (any other road),
 * and show `DiscardQuestion` in place of the footer buttons while `leaving`.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { DISCARD } from '../../constants/copy';
import { Button } from './Button';
import { Notice } from './Notice';

export function useDiscardGuard(dirty, onClose) {
  const [leaving, setLeaving] = useState(null); // what was asked for, while the question is up
  const cameFrom = useRef(null);
  const leave = (then) => {
    if (!dirty) {
      then();
      return;
    }
    if (!leaving) cameFrom.current = document.activeElement;
    setLeaving(() => then);
  };
  const stay = () => {
    setLeaving(null);
    cameFrom.current?.focus?.();
  };
  // Asked to close while the question is up: that answers it with "keep".
  const close = () => (leaving ? stay() : leave(onClose));
  return { leaving, leave, stay, close };
}

export function DiscardQuestion({ guard }) {
  const keep = useRef(null);
  useLayoutEffect(() => {
    keep.current?.focus();
  }, []);
  return (
    <Notice
      tone="warn"
      role="alertdialog"
      aria-label={DISCARD.text}
      style={{ flex: 1 }}
      action={
        <>
          <Button ref={keep} variant="ghost" size="sm" onClick={guard.stay}>
            {DISCARD.keep}
          </Button>
          <Button variant="danger" size="sm" onClick={guard.leaving}>
            {DISCARD.confirm}
          </Button>
        </>
      }
    >
      {DISCARD.text}
    </Notice>
  );
}
