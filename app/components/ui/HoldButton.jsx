import { useCallback, useEffect, useRef, useState } from "react";

const TICK_MS = 16;

// Visually-hidden style (inlined: the blocked page does not import _ui.scss, so
// the shared .um-sr-only class is unavailable there).
const SR_ONLY = {
  position: "absolute",
  width: "1px",
  height: "1px",
  padding: 0,
  margin: "-1px",
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  border: 0,
};

/**
 * HoldButton: press-and-hold to confirm.
 *
 * The user must keep the control pressed for `holdMs` milliseconds. A fill
 * indicator tracks progress. Releasing early (pointer up / leaving the button,
 * or keyboard keyup / blur / Escape) aborts and resets without completing.
 * `onComplete` fires exactly once per successful full hold.
 *
 * Keyboard: hold Space or Enter; release, blur or press Escape to abort.
 * Pointer: press and hold; release, leave or cancel to abort.
 *
 * Accessibility: a native button (implicit `role="button"`) with an
 * `aria-label`, a visible label and a visually-hidden `role="progressbar"`
 * carrying `aria-valuenow` so progress is announced politely. No CSS animation
 * is used, so `prefers-reduced-motion` is honoured by construction.
 *
 * Props:
 *   onComplete - () => void : fired once after a successful full hold
 *   holdMs     - number     : hold duration in ms (default 3000)
 *   label      - string     : accessible name and fallback visible label
 *   children   - ReactNode  : visible label (defaults to `label`)
 *   className  - string     : extra class(es) for the button
 *
 * @since 4.10.0
 */
export const HoldButton = ({
  onComplete,
  holdMs = 3000,
  label,
  children,
  className = "",
}) => {
  const [progress, setProgress] = useState(0); // 0..1
  const intervalRef = useRef(null);
  const startedAtRef = useRef(0);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const holdMsRef = useRef(holdMs);
  holdMsRef.current = holdMs;

  const stopTimer = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    stopTimer();
    startedAtRef.current = 0;
    completedRef.current = false;
    setProgress(0);
  }, [stopTimer]);

  const finish = useCallback(() => {
    stopTimer();
    if (completedRef.current) return;
    completedRef.current = true;
    setProgress(1);
    onCompleteRef.current?.();
  }, [stopTimer]);

  const start = useCallback(() => {
    if (startedAtRef.current || completedRef.current) return; // already holding / done
    startedAtRef.current = Date.now();
    setProgress(0);
    intervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startedAtRef.current;
      const p = Math.min(1, elapsed / holdMsRef.current);
      setProgress(p);
      if (p >= 1) finish();
    }, TICK_MS);
  }, [finish]);

  const abort = useCallback(() => {
    reset();
  }, [reset]);

  useEffect(() => () => stopTimer(), [stopTimer]);

  const onPointerDown = (e) => {
    if (e.button != null && e.button !== 0) return; // primary button only
    start();
  };

  const onKeyDown = (e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault(); // stop Space scroll and the default click
      start();
    } else if (e.key === "Escape") {
      e.preventDefault();
      abort();
    }
  };

  const onKeyUp = (e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      abort();
    }
  };

  const pct = Math.round(progress * 100);

  return (
    <button
      type="button"
      className={`um-hold-btn${className ? " " + className : ""}`}
      aria-label={label}
      onPointerDown={onPointerDown}
      onPointerUp={abort}
      onPointerLeave={abort}
      onPointerCancel={abort}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onBlur={abort}
      style={{
        position: "relative",
        overflow: "hidden",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
        cursor: "pointer",
        border: "1px solid var(--w-divider, rgba(0,0,0,0.16))",
        borderRadius: "999px",
        padding: "10px 24px",
        font: "inherit",
        fontWeight: 600,
        fontSize: "0.8125rem",
        letterSpacing: "0.01em",
        color: "var(--w-ink-1, #0a0a0c)",
        backgroundColor: "var(--w-surface, #ffffff)",
        touchAction: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      {/* Progress fill: grows left-to-right with hold progress. */}
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          width: `${pct}%`,
          background:
            "color-mix(in srgb, var(--w-accent, #1868CF) 26%, transparent)",
          pointerEvents: "none",
        }}
      />
      {/* Visible label (kept above the fill). */}
      <span style={{ position: "relative", zIndex: 1, whiteSpace: "nowrap" }}>
        {children ?? label}
      </span>
      {/* Polite progress announcement for assistive technology. */}
      <span
        role="progressbar"
        aria-label={label ? `${label} progress` : "Hold progress"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        style={SR_ONLY}
      />
    </button>
  );
};
