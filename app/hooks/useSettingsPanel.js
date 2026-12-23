import { useState, useEffect, useRef, useCallback } from 'react';

/** Single source of truth for the default settings tab. */
export const DEFAULT_SETTINGS_TAB = 'general';

export function useSettingsPanel() {
  const [showSettings, setShowSettings] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState(DEFAULT_SETTINGS_TAB);
  // Counts the asks, so asking twice for the same tab goes there twice.
  const [settingsRequest, setSettingsRequest] = useState(0);
  const panelRef = useRef(null);
  // Mirror of showSettings so toggleSettings can read the current value without
  // a stale closure (its dep list is []) and without nesting a setState inside a
  // setState updater (which React double-invokes in StrictMode).
  const showSettingsRef = useRef(false);
  // Keep the ref in sync via an effect: writing refs during render is unsafe
  // under concurrent rendering (a discarded render could observe a stale ref).
  useEffect(() => {
    showSettingsRef.current = showSettings;
  }, [showSettings]);

  useEffect(() => {
    if (!showSettings) return;
    const handler = (e) => {
      if (e.type === 'keydown' && e.key === 'Escape') {
        // A dialog stacked on Settings (New profile, a flow editor) is on top:
        // its own Modal takes this Escape and Settings stays open behind it.
        if (document.querySelectorAll('dialog[open]').length > 1) return;
        setShowSettings(false);
        return;
      }
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        // Only a click on the app root (the canvas) closes the panel. Any
        // portal (Modal, Popup, Select/ActionMenu menu and their backdrops)
        // renders outside `#fullscreen` and handles its own dismissal, so a
        // click there must not tear down the settings stack.
        if (!e.target.closest('#fullscreen')) return;
        setShowSettings(false);
      }
    };
    document.addEventListener('mousedown', handler);
    document.addEventListener('keydown', handler);
    return () => {
      document.removeEventListener('mousedown', handler);
      document.removeEventListener('keydown', handler);
    };
  }, [showSettings]);

  const toggleSettings = useCallback(() => {
    // Reset the initial tab when closing (read the current value from the ref -
    // setState-in-setState is an impure updater).
    if (showSettingsRef.current) setSettingsInitialTab(DEFAULT_SETTINGS_TAB);
    setShowSettings((s) => !s);
  }, []);
  const closeSettings = useCallback(() => {
    setShowSettings(false);
    setSettingsInitialTab(DEFAULT_SETTINGS_TAB);
  }, []);
  const openAtTab = useCallback((tab) => {
    setSettingsInitialTab(tab);
    setSettingsRequest((n) => n + 1);
    setShowSettings(true);
  }, []);

  return { showSettings, settingsInitialTab, settingsRequest, panelRef, toggleSettings, closeSettings, openAtTab };
}
