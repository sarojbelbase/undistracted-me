import { useState, useEffect, useCallback } from 'react';
import { useUIStore } from '../store/useUIStore';

/**
 * Manages widget arrange-mode state.
 * Escape steps back one level: out of resize mode first (a widget's edges are
 * showing), then out of arrange mode.
 */
export function useArrangeMode() {
  const [arrangeMode, setArrangeMode] = useState(false);

  useEffect(() => {
    if (!arrangeMode) return;
    const handler = (e) => {
      if (e.key !== 'Escape') return;
      const ui = useUIStore.getState();
      if (ui.resizeTargetId) ui.setResizeTarget(null);
      else setArrangeMode(false);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [arrangeMode]);

  useEffect(() => {
    if (!arrangeMode) useUIStore.getState().setResizeTarget(null);
  }, [arrangeMode]);

  const toggleArrangeMode = useCallback(() => setArrangeMode(s => !s), []);
  const exitArrangeMode = useCallback(() => setArrangeMode(false), []);

  return { arrangeMode, toggleArrangeMode, exitArrangeMode };
}
