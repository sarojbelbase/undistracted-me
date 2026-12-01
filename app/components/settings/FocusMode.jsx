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
} from 'react-bootstrap-icons';
import { useSettingsStore } from '../../store';
import { useGoogleAccountStore } from '../../store/useGoogleAccountStore';
import { Toggle } from '../ui/Toggle';
import { SettingsRow } from '../ui/SettingsRow';
import { SectionLabel } from './profileVisuals';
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
  { key: 'event', label: 'Next Event', description: 'Upcoming event from your calendar or local list', icon: <CalendarEvent size={13} /> },
  { key: 'occasion', label: 'Occasions', description: 'Upcoming birthdays and anniversaries', icon: <Gift size={13} /> },
  { key: 'stock', label: 'NEPSE Stock', description: 'Live NEPSE price, sparkline and OHL data', icon: <GraphUp size={13} /> },
  { key: 'spotify', label: 'Music Player', description: 'Spotify or browser media session (YouTube, SoundCloud…)', icon: <MusicNoteBeamed size={13} /> },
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* ── Search ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <SectionLabel>Search</SectionLabel>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <SettingsRow label="Show Search Bar" description="Display search in the center of Focus Mode">
            <Toggle checked={focusSearchBar} onChange={setFocusSearchBar} ariaLabel="Show Search Bar" />
          </SettingsRow>
          <SettingsRow label="Top Sites" description="Your most-visited sites when the bar is empty">
            <Toggle checked={focusSearchTopSites} onChange={setFocusSearchTopSites} ariaLabel="Top Sites" />
          </SettingsRow>
          <SettingsRow label="Web Suggestions" description="Autocomplete suggestions from the web">
            <Toggle checked={focusSearchWeb} onChange={setFocusSearchWeb} ariaLabel="Web Suggestions" />
          </SettingsRow>
        </div>
      </div>

      {/* ── Tasks ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <SectionLabel>Tasks</SectionLabel>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <SettingsRow label="Show in Focus Mode" description="Display the Tasks pill in the bottom-right corner">
            <Toggle checked={focusTasks} onChange={setFocusTasks} ariaLabel="Show in Focus Mode" />
          </SettingsRow>
          <SettingsRow
            label="Google Tasks"
            description={googleConnected
              ? (googleProfile?.email ?? 'Connected')
              : 'Add, complete and track tasks from your Google Tasks lists'}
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
      </div>

      {/* ── Panels ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <SectionLabel>Panels</SectionLabel>
        <div style={{
          display: 'flex', flexDirection: 'column',
          borderRadius: 12,
          border: '1px solid var(--card-border)',
          overflow: 'hidden',
        }}>
          {PANELS.map((p, i) => {
            const active = focusPanels[p.key] ?? true;
            const isLast = i === PANELS.length - 1;
            return (
              <div
                key={p.key}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '9px 12px',
                  background: 'var(--panel-bg)',
                  borderBottom: isLast ? 'none' : '1.5px solid var(--w-divider)',
                }}
              >
                <div style={{
                  width: 26, height: 26, borderRadius: 7, flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: active
                    ? 'color-mix(in srgb, var(--w-accent) 12%, transparent)'
                    : 'rgba(0,0,0,0.04)',
                  color: active ? 'var(--w-accent)' : 'var(--w-ink-5)',
                }}>
                  {p.icon}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 11.5, fontWeight: 600, lineHeight: 1.2, color: active ? 'var(--w-ink-2)' : 'var(--w-ink-4)', margin: 0 }}>
                    {p.label}
                  </p>
                  <p style={{ fontSize: 10, color: 'var(--w-ink-5)', marginTop: 1, lineHeight: 1.3 }}>
                    {p.description}
                  </p>
                </div>
                <Toggle
                  checked={active}
                  onChange={(v) => setFocusPanelEnabled(p.key, v)}
                  ariaLabel={p.label}
                />
              </div>
            );
          })}
        </div>
        <div>
          <Button variant="secondary" size="sm" onClick={toggleAllPanels}>
            {allOn ? 'Hide all panels' : 'Show all panels'}
          </Button>
        </div>
        <p style={{ fontSize: 10.5, color: 'var(--w-ink-5)', lineHeight: 1.5, margin: 0 }}>
          Panels with no data (e.g. no running Pomodoro) are hidden automatically.
        </p>
      </div>

      {/* ── Background ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <SectionLabel>Background</SectionLabel>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <SettingsRow
            label="Mirror canvas background"
            description="Use the photo or custom image set in Canvas mode. Turn off to choose a background here."
          >
            <Toggle checked={focusBgSync} onChange={setFocusBgSync} ariaLabel="Mirror canvas background" />
          </SettingsRow>
        </div>
        <div style={{
          opacity: focusBgSync ? 0.45 : 1,
          pointerEvents: focusBgSync ? 'none' : undefined,
          transition: 'opacity 0.2s ease',
          display: 'flex', flexDirection: 'column', gap: 10,
        }}>
          <SegmentedControl
            ariaLabel="Background source"
            options={[
              { value: 'curated', label: 'Curated Photos' },
              { value: 'custom', label: 'Custom URL' },
            ]}
            value={tab}
            onChange={setTab}
          />
          {tab === 'curated' ? (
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
          )}
        </div>
      </div>

    </div>
  );
};
