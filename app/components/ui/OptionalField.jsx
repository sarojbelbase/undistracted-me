import { useEffect, useRef, useState } from 'react';
import { PlusLg } from '../../icons';

/**
 * OptionalField: collapses an optional input behind a "+ Add …" link so add
 * dialogs stay short. It sits next in tab order, so Tab then Enter opens it
 * and moves focus into the field. Starts open when `hasValue` (edit mode).
 *
 * Props:
 *   label    – text after the plus, e.g. "Add note"
 *   hasValue – bool; open from the start when the field already holds a value
 *   children – the field to reveal (input, textarea, picker)
 */
export const OptionalField = ({ label, hasValue = false, children }) => {
  const [open, setOpen] = useState(hasValue);
  const [userOpened, setUserOpened] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!userOpened) return;
    ref.current?.querySelector('input, textarea, button')?.focus();
  }, [userOpened]);

  if (!open && !hasValue) {
    return (
      <button
        type="button"
        className="optional-field__add"
        onClick={() => { setOpen(true); setUserOpened(true); }}
      >
        <PlusLg size={10} />
        <span>{label}</span>
      </button>
    );
  }
  return <div ref={ref}>{children}</div>;
};
