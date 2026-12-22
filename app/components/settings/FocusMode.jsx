/**
 * Focus Mode: every Focus Mode setting in one place.
 *
 * Sections (separated by space): Search, Tasks, Panels, Background. This
 * replaces the separate FocusModeSettings dialog; Focus Mode reads dateFormat /
 * clockFormat from the global Date & time tab instead.
 *
 * Background persists via the photos utility (setBgSource + the
 * fm_custom_bg_url localStorage key) and dispatches `focus_mode_changed` so an
 * open Focus Mode picks the change up live. The picker UI is the shared
 * CanvasBackgroundPicker (also used by Appearance); Focus Mode wires its
 * persistence through the picker's callbacks.
 *
 * Canvas mode: uses var(--w-*) CSS tokens only.
 */

import { useState, useCallback } from 'react';
import {
  ClockFill,
  CalendarEvent,
  Gift,
  GraphUp,
  MusicNoteBeamed,
} from '../../icons';
import { useSettingsStore } from '../../store';
import { useGoogleAccountStore } from '../../store/useGoogleAccountStore';
import { Toggle } from '../ui/Toggle';
import { SettingsRow } from '../ui/SettingsRow';
import { SettingsSection } from '../ui/SettingsSection';
import { IconTile } from '../ui/IconTile';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Button } from '../ui/Button';
import { CanvasBackgroundPicker } from './CanvasBackgroundPicker';
import {
  getPhotoLibrary,
  updatePhotoColor,
  getBgSource,
  setBgSource,
} from '../../utilities/photos';

const CUSTOM_URL_KEY = 'fm_custom_bg_url';

// ─── Panels ───────────────────────────────────────────────────────────────────

const PANELS = [
  { key: 'pomodoro', label: 'Pomodoro', description: 'Timer and progress bar while a session is running', icon: <ClockFill size={13} /> },
  { key: 'event', label: 'Next event', description: 'Upcoming event from your calendar or local list', icon: <CalendarEvent size={13} /> },
  { key: 'occasion', label: 'Occasions', description: 'Upcoming birthdays and anniversaries', icon: <Gift size={13} /> },
  { key: 'stock', label: 'NEPSE stock', description: 'Live NEPSE price, sparkline and OHL data', icon: <GraphUp size={13} /> },
  { key: 'spotify', label: 'Music player', description: 'Spotify or browser media session (YouTube, SoundCloud…)', icon: <MusicNoteBeamed size={13} /> },
];

// ─── Background helpers ──────────────────────────────────────────────────────

const notifyFocusModeChanged = () => {
  globalThis.dispatchEvent(new Event('focus_mode_changed'));
};

const writeCustomUrl = (url) => {
  try {
    if (url) localStorage.setItem(CUSTOM_URL_KEY, url);
    else localStorage.removeItem(CUSTOM_URL_KEY);
  } catch { /* storage unavailable */ }
};

// ─── Main export ─────────────────────────────────────────────────────────────

export const FocusMode = () => {
  // Search
  const focusSearchBar = useSettingsStore((s) => s.focusSearchBar ?? true);
  const setFocusSearchBar = useSettingsStore((s) => s.setFocusSearchBar);
  const focusSearchTopSites = useSettingsStore((s) => s.focusSearchTopSites ?? true);
  const setFocusSearchTopSites = useSettingsStore((s) => s.setFocusSearchTopSites);
  const focusSearchWeb = useSettingsStore((s) => s.focusSearchWeb ?? true);
  const setFocusSearchWeb = useSettingsStore((s) => s.setFocusSearchWeb);

  // Tasks
  const focusTasks = useSettingsStore((s) => s.focusTasks ?? true);
  const setFocusTasks = useSettingsStore((s) => s.setFocusTasks);
  const googleConnected = useGoogleAccountStore((s) => s.connected);
  const googleProfile = useGoogleAccountStore((s) => s.profile);
  const googleConnecting = useGoogleAccountStore((s) => s.connecting);
  const googleConnect = useGoogleAccountStore((s) => s.connect);
  const googleDisconnect = useGoogleAccountStore((s) => s.disconnect);

  // Panels
  const focusPanels = useSettingsStore((s) => s.focusPanels ?? {});
  const setFocusPanelEnabled = useSettingsStore((s) => s.setFocusPanelEnabled);
  const allOn = PANELS.every((p) => focusPanels[p.key] ?? true);
  const toggleAllPanels = () => {
    PANELS.forEach((p) => setFocusPanelEnabled(p.key, !allOn));
  };

  // Background
  const focusBgSync = useSettingsStore((s) => s.focusBgSync);
  const setFocusBgSync = useSettingsStore((s) => s.setFocusBgSync);
  const [bgSource, setBgSourceState] = useState(() => getBgSource());
  const [tab, setTab] = useState(() => (getBgSource() === 'custom' ? 'custom' : 'curated'));
  const [customUrl, setCustomUrl] = useState(() => {
    try { return localStorage.getItem(CUSTOM_URL_KEY) || null; } catch { return null; }
  });
  const [activePhotoId, setActivePhotoId] = useState(() => {
    if (getBgSource() === 'curated') return getPhotoLibrary()[0]?.id ?? null;
    return null;
  });

  const applyPhoto = useCallback((photo) => {
    setBgSource('curated');
    setBgSourceState('curated');
    setActivePhotoId(photo.id);
    notifyFocusModeChanged();
  }, []);

  const applyDefault = useCallback(() => {
    setBgSource('default');
    setBgSourceState('default');
    setActivePhotoId(null);
    notifyFocusModeChanged();
  }, []);

  const applyCustom = useCallback((url) => {
    setBgSource('custom');
    writeCustomUrl(url);
    setCustomUrl(url);
    setBgSourceState('custom');
    notifyFocusModeChanged();
  }, []);

  const clearCustom = useCallback(() => {
    setBgSource('default');
    writeCustomUrl(null);
    setCustomUrl(null);
    setBgSourceState('default');
    notifyFocusModeChanged();
  }, []);

  // Persist the dominant colour the shared tile extracts so the placeholder
  // survives a page refresh.
  const handleColorExtracted = useCallback((id, color) => {
    updatePhotoColor(id, color);
  }, []);

  return (
    <div className="settings-stack">

      {/* ── Search ── */}
      <SettingsSection title="Search">
        <div className="settings-rows">
          <SettingsRow label="Search bar" description="Search in the middle of Focus Mode">
            <Toggle checked={focusSearchBar} onChange={setFocusSearchBar} ariaLabel="Search bar" />
          </SettingsRow>
          <SettingsRow label="Top sites" description="Your most-visited sites when the bar is empty">
            <Toggle checked={focusSearchTopSites} onChange={setFocusSearchTopSites} ariaLabel="Top sites" />
          </SettingsRow>
          <SettingsRow label="Web suggestions" description="Autocomplete suggestions from the web">
            <Toggle checked={focusSearchWeb} onChange={setFocusSearchWeb} ariaLabel="Web suggestions" />
          </SettingsRow>
        </div>
      </SettingsSection>

      {/* ── Tasks ── */}
      <SettingsSection title="Tasks">
        <div className="settings-rows">
          <SettingsRow label="Tasks pill" description="Bottom-right corner of Focus Mode">
            <Toggle checked={focusTasks} onChange={setFocusTasks} ariaLabel="Tasks pill" />
          </SettingsRow>
          <SettingsRow
            label="Google Tasks"
            description={googleConnected
              ? (googleProfile?.email ?? 'Connected')
              : 'Sync tasks from Google Tasks'}
          >
            {googleConnected ? (
              <Button variant="secondary" size="sm" onClick={googleDisconnect}>Disconnect</Button>
            ) : (
              <Button variant="secondary" size="sm" onClick={googleConnect} disabled={googleConnecting}>
                {googleConnecting ? 'Connecting…' : 'Connect'}
              </Button>
            )}
          </SettingsRow>
        </div>
      </SettingsSection>

      {/* ── Panels ── */}
      <SettingsSection title="Panels">
        <p className="settings-intro">Panels with nothing to show stay hidden.</p>
        <div className="settings-rows">
          {PANELS.map((p) => {
            const active = focusPanels[p.key] ?? true;
            return (
              <SettingsRow
                key={p.key}
                icon={<IconTile size="md" tone={active ? 'accent' : 'neutral'}>{p.icon}</IconTile>}
                label={p.label}
                description={p.description}
              >
                <Toggle
                  checked={active}
                  onChange={(v) => setFocusPanelEnabled(p.key, v)}
                  ariaLabel={p.label}
                />
              </SettingsRow>
            );
          })}
          <SettingsRow label="All panels">
            <Button variant="ghost" size="sm" onClick={toggleAllPanels}>
              {allOn ? 'Hide all' : 'Show all'}
            </Button>
          </SettingsRow>
        </div>
      </SettingsSection>

      {/* ── Background ── */}
      <SettingsSection title="Background">
        <div className="settings-rows">
          <SettingsRow
            label="Mirror canvas background"
            description="Use the canvas background. Turn off to pick one here."
          >
            <Toggle checked={focusBgSync} onChange={setFocusBgSync} ariaLabel="Mirror canvas background" />
          </SettingsRow>
          {!focusBgSync && (
            <SettingsRow label="Source">
              <SegmentedControl
                inline
                size="sm"
                ariaLabel="Background source"
                options={[
                  { value: 'curated', label: 'Curated photos' },
                  { value: 'custom', label: 'Custom URL' },
                ]}
                value={tab}
                onChange={setTab}
              />
            </SettingsRow>
          )}
        </div>
        {!focusBgSync && (tab === 'curated' ? (
          <CanvasBackgroundPicker
            type="photo"
            activePhotoId={bgSource === 'curated' ? activePhotoId : null}
            onSelectPhoto={applyPhoto}
            showDefaultTile
            onApplyDefault={applyDefault}
            allowDelete
            onExtractColor={handleColorExtracted}
          />
        ) : (
          <CanvasBackgroundPicker
            type="custom"
            initialUrl={customUrl}
            isActive={bgSource === 'custom'}
            onApplyCustom={applyCustom}
            onClearCustom={clearCustom}
          />
        ))}
      </SettingsSection>

    </div>
  );
};
