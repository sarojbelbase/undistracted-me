import { DashLg, PlusLg } from '../../icons';
import { TooltipBtn } from './TooltipBtn';

/**
 * QuantityStepper: [−] count [+] for "how many of this are on the canvas".
 *
 * At zero only the [+] shows (the − and the count keep their space, hidden, so
 * rows with and without instances stay aligned). Purely neutral: active state is
 * carried by ink weight, never by accent colour.
 *
 * Props:
 *   value           – number; current count
 *   onIncrement     – () => void
 *   onDecrement     – () => void
 *   min             – number (default 0); the − is disabled at or below it
 *   max             – number (optional); the + is disabled at or above it
 *   disabled        – bool; disables both buttons (e.g. unsupported)
 *   label           – string (optional); accessible name of the group
 *   incrementLabel  – string; tooltip + aria-label of the + (default "Add one")
 *   decrementLabel  – string; tooltip + aria-label of the − (default "Remove one")
 *   emptyLabel      – string (optional); when set, the zero state is a single
 *                     labelled pill ("+ Add") instead of a lone round [+], and
 *                     the − and count are not rendered until the first add
 *   className       – extra classes
 *
 * Styling lives in app/styles/_ui.scss (.um-stepper*).
 */
export const QuantityStepper = ({
  value,
  onIncrement,
  onDecrement,
  min = 0,
  max,
  disabled = false,
  label,
  incrementLabel = 'Add one',
  decrementLabel = 'Remove one',
  emptyLabel,
  className = '',
}) => {
  const hasValue = value > min;

  if (emptyLabel && !hasValue) {
    return (
      <div role="group" aria-label={label} className={`um-stepper um-stepper--empty ${className}`.trim()}>
        <button
          type="button"
          className="um-stepper__pill"
          aria-label={incrementLabel}
          disabled={disabled || (max != null && value >= max)}
          onClick={(e) => { e.stopPropagation(); onIncrement?.(); }}
        >
          <PlusLg size={11} />
          <span>{emptyLabel}</span>
        </button>
      </div>
    );
  }

  return (
    <div role="group" aria-label={label} className={`um-stepper ${hasValue ? 'um-stepper--active' : ''} ${className}`.trim()}>
      <TooltipBtn
        type="button"
        className="um-stepper__btn"
        tooltip={decrementLabel}
        aria-label={decrementLabel}
        disabled={disabled || !hasValue}
        onClick={(e) => { e.stopPropagation(); onDecrement?.(); }}
        style={{ visibility: hasValue ? 'visible' : 'hidden' }}
      >
        <DashLg size={11} />
      </TooltipBtn>

      <output className="um-stepper__count" aria-live="polite" style={{ visibility: hasValue ? 'visible' : 'hidden' }}>
        {value}
      </output>

      <TooltipBtn
        type="button"
        className="um-stepper__btn"
        tooltip={incrementLabel}
        aria-label={incrementLabel}
        disabled={disabled || (max != null && value >= max)}
        onClick={(e) => { e.stopPropagation(); onIncrement?.(); }}
      >
        <PlusLg size={11} />
      </TooltipBtn>
    </div>
  );
};
