import { Button } from './Button';

/**
 * StepDots: where you are in a run of steps, and a way to jump.
 *
 * Props:
 *   steps  - [{ id, label }]
 *   index  - the step showing
 *   onGo   - (index) => void
 *   canGo  - (index) => boolean; steps that cannot be opened yet (default: all can)
 *   label  - aria-label of the group
 */
export const StepDots = ({ steps, index, onGo, canGo, label }) => (
  <nav className="um-dots" aria-label={label}>
    {steps.map((step, i) => (
      <Button
        key={step.id}
        variant="bare"
        className="um-dots__btn"
        aria-label={`Step ${i + 1} of ${steps.length}: ${step.label}`}
        aria-current={i === index ? 'step' : undefined}
        title={step.label}
        disabled={canGo ? !canGo(i) : undefined}
        onClick={() => onGo(i)}
      >
        <span className={`um-dots__dot ${i === index ? 'is-active' : ''}`} />
      </Button>
    ))}
  </nav>
);
