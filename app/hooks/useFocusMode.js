import { useState, useEffect, useCallback } from 'react';

// Platform detection: evaluated once at module load, never changes at runtime.
const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent);
export const focusShortcut = isMac ? '⌥⇧F' : 'Alt+Shift+F';

const TYPING = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

/**
 * Manages focus mode visibility state + the Alt+Shift+F keyboard shortcut.
 * Returns stable callbacks so callers can safely pass them as event handlers.
 */
export function useFocusMode(defaultView) {
  const [showFocusMode, setShowFocusMode] = useState(() => defaultView === 'focus');
  const [focusModeEverShown, setFocusModeEverShown] = useState(() => defaultView === 'focus');

  useEffect(() => {
    const handleKey = (e) => {
      // Option changes the letter on a Mac, so the key itself counts too.
      if (!e.altKey || !e.shiftKey || (e.code !== 'KeyF' && e.key.toLowerCase() !== 'f')) return;
      if (document.activeElement?.closest?.(TYPING)) return;
      setFocusModeEverShown(true); // idempotent "ever shown" flag
      setShowFocusMode(v => !v);
    };
    globalThis.addEventListener('keydown', handleKey);
    return () => globalThis.removeEventListener('keydown', handleKey);
  }, []);

  const openFocusMode = useCallback(() => {
    setFocusModeEverShown(true);
    setShowFocusMode(true);
  }, []);

  const closeFocusMode = useCallback(() => setShowFocusMode(false), []);

  return { showFocusMode, focusModeEverShown, openFocusMode, closeFocusMode };
}
