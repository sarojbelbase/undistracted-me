/**
 * StepDialog: the one dialog every add, edit and settings form uses.
 *
 * One width, one header, one footer. A dialog with steps keeps the same height on
 * each of them, so the buttons stay under the cursor, like the Quick Tour. A
 * dialog without steps is as tall as what is in it. Nothing in here grows until
 * it touches the window: when a form does not fit, it gets another step.
 *
 * Three parts, from the outside in:
 *   StepDialog   a whole form: the shell, its pages, Cancel, the main button and
 *                "Discard your changes?"
 *   DialogShell  just the frame and header (BaseSettingsModal uses it, so a lazy
 *                settings panel fills in a dialog that is already on screen)
 *   DialogPages  body and footer. A settings panel returns this: it saves as you
 *                go, so it has no main button. Steps end in Done
 *   DialogBody   one page with no footer, for a short settings panel
 *
 * Writing steps:
 *   { id, label, hint, valid, content }
 *   label    names the step: the dots and "Next: label" say it
 *   hint     the line under the title while the step shows (else `subtitle`)
 *   valid    false holds Next until the step can be left (default: it can)
 *   content  the fields
 * Put what is required first. Set `anytime` when the later steps are optional or
 * when editing: the main button is then there from the first step.
 */
import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from '../../icons';
import { BUTTONS, STEPS } from '../../constants/copy';
import { AddDialogHeader } from './AddDialogHeader';
import { Button } from './Button';
import { DiscardQuestion, useDiscardGuard } from './DiscardGuard';
import { Modal } from './Modal';
import { Notice } from './Notice';
import { StepDots } from './StepDots';
import { useSteps } from './useSteps';

/** What the frame gives its pages: { close, guard, setHint }. */
export const DialogContext = createContext(null);

/**
 * @param {object} props
 *   icon      ReactNode on the accent tile
 *   title     what this is: "New task", "Clock"
 *   subtitle  one short line under it
 *   ariaLabel defaults to the title
 *   onClose   Escape, the backdrop, the close button and Cancel
 *   guard     from useDiscardGuard, when closing has to ask first
 *   zIndex    only for a dialog opened from a full-screen view
 */
export function DialogShell({ icon, title, subtitle, ariaLabel, onClose, guard, zIndex, children }) {
  const [hint, setHint] = useState(null);
  const context = useMemo(() => ({ close: onClose, guard, setHint }), [onClose, guard]);
  return (
    <Modal onClose={onClose} ariaLabel={ariaLabel ?? title} className="step-dialog" zIndex={zIndex}>
      <AddDialogHeader icon={icon} title={title} subtitle={hint ?? subtitle} onClose={onClose} />
      <DialogContext.Provider value={context}>{children}</DialogContext.Provider>
    </Modal>
  );
}

/** One page and no footer, for a short settings panel. */
export const DialogBody = ({ children }) => (
  <div className="step-dialog__body"><div className="step-dialog__page">{children}</div></div>
);

/** Pages drawn without a frame, as in a unit test. */
const ALONE = { close: () => {}, setHint: () => {} };

const FIELD = 'input:not([type="hidden"]):not([disabled]), textarea:not([disabled])';

/**
 * The body and the footer. `main` is the form's main button, if there is one.
 * `start` is the id of the step to open on (default: the first). `steady` keeps the
 * height of a dialog with steps while there is one step.
 */
export function DialogPages({ steps, main, start, steady = false }) {
  const { close, guard, setHint } = useContext(DialogContext) ?? ALONE;
  const { index, motion, phase, goTo } = useSteps(steps.length, Math.max(0, steps.findIndex((s) => s.id === start)));
  const body = useRef(null);
  const step = steps[index];
  const many = steps.length > 1;
  const last = index === steps.length - 1;
  // A step can be opened when nothing before it still needs an answer.
  const canGo = (to) => steps.slice(0, to).every((s) => s.valid !== false);

  // Typing can start right away, on the first step and on every next one.
  useLayoutEffect(() => {
    const el = body.current;
    if (!el || el.contains(document.activeElement)) return;
    if (main) el.querySelector(FIELD)?.focus();
  }, [step.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => setHint(step.hint ?? null), [step.hint, setHint]);

  const next = (e) => {
    e?.preventDefault();
    if (canGo(index + 1)) goTo(index + 1);
  };
  // Enter does what the filled button does.
  const mainFirst = main && (last || main.anytime);
  const submit = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (guard?.leaving || phase === 'leaving') return;
    if (!mainFirst) next();
    else if (main.valid !== false && !main.busy) main.onSubmit();
  };

  const Frame = main ? 'form' : 'div';
  return (
    <Frame className="step-dialog__frame" onSubmit={main ? submit : undefined} noValidate={main ? true : undefined}>
      <div
        ref={body}
        className={`step-dialog__body ${many || steady ? 'is-steady' : ''} ${motion}`}
        aria-busy={main?.busy || undefined}
      >
        <div key={step.id} className="step-dialog__page">{step.content}</div>
      </div>
      {many ? (
        <span className="um-sr-only" aria-live="polite">{STEPS.at(index + 1, steps.length, step.label)}</span>
      ) : null}
      {main?.error ? (
        <div className="step-dialog__error"><Notice tone="danger" role="alert">{main.error}</Notice></div>
      ) : null}
      {many || main ? (
        <div className="step-dialog__footer" data-steps={many || undefined}>
          {guard?.leaving ? (
            <DiscardQuestion guard={guard} />
          ) : (
            <>
              <div className="step-dialog__side">
                {index > 0 ? (
                  <Button variant="ghost" onClick={() => goTo(index - 1)}>
                    <ArrowLeft size={12} aria-hidden="true" />
                    {STEPS.back}
                  </Button>
                ) : main ? (
                  <Button variant="ghost" onClick={close} disabled={main.busy}>{BUTTONS.cancel}</Button>
                ) : null}
                {main?.extra}
              </div>
              {many ? (
                <StepDots steps={steps} index={index} onGo={goTo} canGo={canGo} label={STEPS.progress} />
              ) : null}
              <div className="step-dialog__side step-dialog__side--end">
                {!last ? (
                  <Button
                    key="next"
                    variant={mainFirst ? 'secondary' : 'primary'}
                    type={main && !mainFirst ? 'submit' : 'button'}
                    onClick={main && !mainFirst ? undefined : next}
                    disabled={!canGo(index + 1)}
                  >
                    {mainFirst ? steps[index + 1].label : STEPS.next(steps[index + 1].label)}
                  </Button>
                ) : null}
                {mainFirst ? (
                  <Button key="main" variant={main.danger ? 'danger' : 'primary'} type="submit" disabled={main.valid === false || main.busy}>
                    {main.busy ? (main.busyLabel ?? main.label) : main.label}
                  </Button>
                ) : null}
                {last && !main ? (
                  <Button key="done" variant="primary" onClick={close}>{STEPS.done}</Button>
                ) : null}
              </div>
            </>
          )}
        </div>
      ) : null}
    </Frame>
  );
}

/**
 * @param {object} props  the shell's props, and:
 *   steps     the steps (see above), or `children` for a form with one page
 *   submit    the main button: "Add task", "Save changes"
 *   onSubmit  () => void; also Enter in a field
 *   valid     may it be saved now (default: when every step is valid)
 *   anytime   bool; the main button is there on every step
 *   dirty     bool; every way out asks first
 *   busy, busyLabel  while saving: "Saving…"
 *   error     string; said above the footer, the dialog stays open
 *   extra     ReactNode beside Cancel, like a Test button
 *   start     id of the step to open on, when an edit is about a later one
 *   steady    bool; one step now, but a choice in it can bring more: keep the height
 *   danger    bool; the main button removes something, so it is red
 *
 * `children` and a step's `content` may be a function of `leave(then)`, for a
 * button that leaves the dialog by another road.
 */
export function StepDialog({
  steps, children, submit, onSubmit, valid, anytime = false, dirty = false,
  busy = false, busyLabel, error, extra, start, steady, danger = false, onClose, ...shell
}) {
  const guard = useDiscardGuard(dirty, onClose);
  const pages = (steps ?? [{ id: 'only', label: shell.title, content: children }]).map((s) => (
    typeof s.content === 'function' ? { ...s, content: s.content(guard.leave) } : s
  ));
  const main = submit ? {
    label: submit, onSubmit, anytime, busy, busyLabel, error, extra, danger,
    valid: valid ?? pages.every((s) => s.valid !== false),
  } : undefined;
  return (
    // Nothing closes a dialog that is saving.
    <DialogShell {...shell} guard={guard} onClose={busy ? stay : guard.close}>
      <DialogPages steps={pages} main={main} start={start} steady={steady} />
    </DialogShell>
  );
}

const stay = () => {};
