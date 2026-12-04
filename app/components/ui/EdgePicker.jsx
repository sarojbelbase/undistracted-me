/**
 * EdgePicker: four-edge position picker with spatial meaning.
 *
 * Renders a mini page with one attached tab per edge of the viewport. The
 * selected tab is accent filled, so the control reads as "where the notch
 * hangs" rather than as four abstract words. Used by the notch settings row.
 *
 * Keyboard: the container is one tab stop. Arrow Right/Down cycle forward and
 * Arrow Left/Up cycle backward, wrapping around, with focus following the
 * selection (roving tabindex). Clicking a tab selects it directly.
 *
 * Props:
 *   value     – 'top' | 'bottom' | 'left' | 'right'
 *   onChange  – (next: 'top' | 'bottom' | 'left' | 'right') => void
 *   ariaLabel – accessible name for the group (default "Notch position")
 */

import { useRef } from "react";

const EDGES = ["top", "bottom", "left", "right"];
const LABELS = { top: "Top", bottom: "Bottom", left: "Left", right: "Right" };

export const EdgePicker = ({ value, onChange, ariaLabel = "Notch position" }) => {
  const groupRef = useRef(null);

  const onKeyDown = (event) => {
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (!step) return;

    event.preventDefault();
    const current = Math.max(0, EDGES.indexOf(value));
    const next = EDGES[(current + step + EDGES.length) % EDGES.length];
    onChange(next);
    groupRef.current?.querySelector(`[data-e="${next}"]`)?.focus();
  };

  return (
    <div
      ref={groupRef}
      className="um-edge"
      role="radiogroup"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
    >
      {EDGES.map((edge) => (
        <button
          key={edge}
          type="button"
          role="radio"
          data-e={edge}
          aria-checked={value === edge}
          aria-label={LABELS[edge]}
          tabIndex={value === edge ? 0 : -1}
          onClick={() => onChange(edge)}
        />
      ))}
    </div>
  );
};
