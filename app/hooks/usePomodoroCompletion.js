import { useEffect, useRef } from "react";
import { onClockTick } from "../utilities/sharedClock";
import { readPomodoro, completePomodoro } from "../widgets/pomodoro/utils";
import { SOURCE } from "../widgets/pomodoro/constants";

/**
 * Completes a running pomodoro that reaches zero while the canvas widget is
 * unmounted (Note Mode). Subscribes to the shared 1s clock (never a per-component
 * setInterval) and, on the tick where a session's wall-clock remaining hits 0,
 * fires the same chime + notification + history + auto-break path the canvas
 * widget and Focus Mode use.
 *
 * Safe to call alongside usePomodoroPresence (which owns the display): this hook
 * performs no rendering and returns nothing. It only runs its side effects once
 * per completed session, tracked via the previous-state ref.
 */
export const usePomodoroCompletion = () => {
  const lastRef = useRef(null);
  const cachedRef = useRef(null);

  useEffect(
    () =>
      onClockTick(() => {
        const cached = cachedRef.current;
        let next;
        if (cached && cached.endTime != null) {
          const remaining = Math.round((cached.endTime - Date.now()) / 1000);
          next = remaining > 0 ? { ...cached, remaining } : null;
        } else {
          next = readPomodoro();
        }
        cachedRef.current = next;

        const prev = lastRef.current;
        if (prev && prev.remaining > 0 && (!next || next.remaining <= 0)) {
          cachedRef.current = completePomodoro(prev, SOURCE.NOTE);
        }
        lastRef.current = next;
        // A focus session must end (chime, notification) in a hidden tab too.
      }, { background: true }),
    []
  );
};
