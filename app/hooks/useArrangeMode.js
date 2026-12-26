import { useState, useLayoutEffect, useCallback } from 'react';

/** Manages widget arrange-mode state. Escape leaves arrange mode. */
export function useArrangeMode() {
  const [arrangeMode, setArrangeMode] = useState(false);

  // Not useEffect: Preact runs that after the next paint, and an Escape pressed
  // before it would be lost.
  useLayoutEffect(() => {
    if (!arrangeMode) return;
    const handler = (e) => {
      if (e.key === 'Escape') setArrangeMode(false);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [arrangeMode]);

  const toggleArrangeMode = useCallback(() => setArrangeMode(s => !s), []);
  const exitArrangeMode = useCallback(() => setArrangeMode(false), []);

  return { arrangeMode, toggleArrangeMode, exitArrangeMode };
}
