/**
 * StepHeader: the title block every tour step opens with.
 *
 * One component so every step has the same hierarchy: a single h2 (also the
 * dialog's accessible name via id="qt2-title") and one sentence that says what
 * to do on this step. No eyebrow, no step counter in the copy (the dots carry
 * progress).
 */
export const StepHeader = ({ title, subtitle }) => (
  <header className="qt2-head">
    <h2 id="qt2-title" className="qt2-title">
      {title}
    </h2>
    {subtitle ? <p className="qt2-sub">{subtitle}</p> : null}
  </header>
);
