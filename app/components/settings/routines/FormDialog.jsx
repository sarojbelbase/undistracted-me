/**
 * FormDialog: the shell of every Routines and Flows dialog.
 *
 * The same parts in the same place each time: the shared header, a body that
 * scrolls, then one footer with Cancel and the main button on the right. Nothing
 * goes under the footer. Typing can start right away: the first field has focus.
 *
 * Props:
 *   ariaLabel      - string; defaults to `title`
 *   icon           - ReactNode for the header tile
 *   title/subtitle - header text
 *   width          - number, px (default 420)
 *   cancel/submit  - button labels; without `submit` there is no footer
 *   submitDisabled - bool
 *   onSubmit       - () => void
 *   form           - string; id of a <form> in the body. The main button then
 *                    submits it and so does Enter in one of its fields
 *   onClose        - () => void; also Escape, the close button and Cancel
 *   dirty          - bool; every way out then asks first
 *
 * `children` may be a function of `leave(then)`, for a button that leaves the
 * dialog by another road.
 */
import { useLayoutEffect, useRef } from 'react';
import { AddDialogHeader } from '../../ui/AddDialogHeader';
import { Button } from '../../ui/Button';
import { DiscardQuestion, useDiscardGuard } from '../../ui/DiscardGuard';
import { Modal } from '../../ui/Modal';

export function FormDialog({
  ariaLabel,
  icon,
  title,
  subtitle,
  width = 420,
  cancel,
  submit,
  submitDisabled = false,
  onSubmit,
  form,
  onClose,
  dirty = false,
  children,
}) {
  const body = useRef(null);
  useLayoutEffect(() => {
    body.current?.querySelector('input, textarea')?.focus();
  }, []);

  const guard = useDiscardGuard(dirty, onClose);

  return (
    <Modal onClose={guard.close} ariaLabel={ariaLabel ?? title} className="auto-dialog" style={{ width }}>
      <AddDialogHeader icon={icon} title={title} subtitle={subtitle} onClose={guard.close} />
      <div ref={body} className="auto-dialog__body">
        {typeof children === 'function' ? children(guard.leave) : children}
      </div>
      {submit ? (
        <div className="auto-dialog__footer">
          {guard.leaving ? (
            <DiscardQuestion guard={guard} />
          ) : (
            <>
              <Button variant="ghost" onClick={guard.close}>
                {cancel}
              </Button>
              <Button
                variant="primary"
                type={form ? 'submit' : 'button'}
                form={form}
                onClick={onSubmit}
                disabled={submitDisabled}
              >
                {submit}
              </Button>
            </>
          )}
        </div>
      ) : null}
    </Modal>
  );
}
