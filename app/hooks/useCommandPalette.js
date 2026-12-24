import { useEffect } from 'react';
import { useUIStore } from '../store/useUIStore';

// Platform detection: evaluated once at module load, never changes at runtime.
const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent);
export const cmdKey = isMac ? '⌘K' : 'Ctrl+K';

/** A key typed here goes into the field, so `/` is a slash, not a shortcut. */
const isTyping = (el) =>
  !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName ?? ''));

/** `/` alone, outside a field and outside any open dialog (Settings has its own). */
export const isSlashShortcut = (e) =>
  e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey &&
  !isTyping(e.target) && !document.querySelector('dialog[open]');

/**
 * Manages command palette visibility + the Cmd+K / Ctrl+K keyboard shortcut,
 * and `/`, which opens search the same way but never closes it.
 *
 * Routing:
 *   - Focus Mode active  → dispatches `um:focus_search_bar` to focus the inline
 *                          search pill instead of opening this overlay.
 *   - Dashboard active   → toggles `commandPaletteOpen` in useUIStore.
 *
 * Always calls e.preventDefault() to suppress the browser's own Cmd+K behaviour.
 */
export function useCommandPalette() {
  const commandPaletteOpen = useUIStore((s) => s.commandPaletteOpen);
  const closeCommandPalette = useUIStore((s) => s.closeCommandPalette);

  useEffect(() => {
    const handleKey = (e) => {
      const slash = isSlashShortcut(e);
      if (!slash && !((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) return;
      e.preventDefault();

      // The tour covers the page: the palette would open underneath it.
      if (document.querySelector('.qt2-overlay')) return;

      const state = useUIStore.getState();

      // In Focus Mode: route to the inline search bar.
      if (state.focusModeActive) {
        globalThis.dispatchEvent(new CustomEvent('um:focus_search_bar'));
        return;
      }

      // In Note Mode: no inline search; suppress the palette (distraction-free).
      if (state.noteModeActive) return;

      if (state.commandPaletteOpen) {
        if (!slash) state.closeCommandPalette();
      } else state.openCommandPalette();
    };

    globalThis.addEventListener('keydown', handleKey);
    return () => globalThis.removeEventListener('keydown', handleKey);
  }, []);

  return { commandPaletteOpen, closeCommandPalette };
}
