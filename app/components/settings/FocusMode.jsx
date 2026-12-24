/**
 * Focus Mode: every Focus Mode setting in one place: search, bookmarks, tasks, panels and
 * background. The date and clock formats are app-wide (General).
 *
 * The Google account is managed in Accounts & data only. Disconnecting it here
 * used to end Calendar, Contacts and Sync as well, without saying so, so this
 * tab only points there while Google Tasks has nothing to show.
 *
 * Props:
 *   onNavigate  (tabId) => void : opens another settings tab
 *
 * The background is one control: the same as the widgets, photos or an image
 * link. It persists via the photos utility (setBgSource + the fm_custom_bg_url
 * localStorage key) and dispatches `focus_mode_changed` so an open Focus Mode
 * picks the change up live. The picker UI is the shared CanvasBackgroundPicker
 * (also used by Appearance); Focus Mode wires its persistence through the
 * picker's callbacks.
 *
 * The words are in copy/focusMode.js.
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
import { useResolvedFocus } from '../../hooks/useResolvedFocus';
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
import { rowProps } from './copy/read';
import { focusMode } from './copy/focusMode';

const { rows, text } = focusMode;

const CUSTOM_URL_KEY = 'fm_custom_bg_url';

// ─── Panels ───────────────────────────────────────────────────────────────────

const PANELS = [
  { key: 'pomodoro', icon: <ClockFill size={13} /> },
  { key: 'event', icon: <CalendarEvent size={13} /> },
  { key: 'occasion', icon: <Gift size={13} /> },
  { key: 'stock', icon: <GraphUp size={13} /> },
  { key: 'spotify', icon: <MusicNoteBeamed size={13} /> },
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

export const FocusMode = ({ onNavigate }) => {
  // Search
  const focusSearchBar = useSettingsStore((s) => s.focusSearchBar ?? true);
  const setFocusSearchBar = useSettingsStore((s) => s.setFocusSearchBar);
  // A profile can turn the bar on over this switch, so its two options stay
  // available whenever a bar can show.
  const barCanShow = useResolvedFocus().focusSearchBar || focusSearchBar;
  const focusSearchTopSites = useSettingsStore((s) => s.focusSearchTopSites ?? true);
  const setFocusSearchTopSites = useSettingsStore((s) => s.setFocusSearchTopSites);
  const focusSearchWeb = useSettingsStore((s) => s.focusSearchWeb ?? true);
  const setFocusSearchWeb = useSettingsStore((s) => s.setFocusSearchWeb);

  // Bookmarked sites
  const focusSites = useSettingsStore((s) => s.focusSites ?? true);
  const setFocusSites = useSettingsStore((s) => s.setFocusSites);

  // Tasks
  const focusTasks = useSettingsStore((s) => s.focusTasks ?? true);
  const setFocusTasks = useSettingsStore((s) => s.setFocusTasks);
  const googleConnected = useGoogleAccountStore((s) => s.connected);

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

  // 'same' follows the widgets background. The other two show their picker.
  const chooseBackground = (value) => {
    setFocusBgSync(value === 'same');
    if (value !== 'same') setTab(value);
  };

  return (
    <div className="settings-stack">

      {/* ── Search and tasks ── */}
      <div className="settings-rows">
        <SettingsRow {...rowProps(rows, 'focus-search-bar')}>
          <Toggle checked={focusSearchBar} onChange={setFocusSearchBar} ariaLabel={rows['focus-search-bar'].label} />
        </SettingsRow>
        {barCanShow && (
          <>
            <SettingsRow {...rowProps(rows, 'focus-top-sites')}>
              <Toggle checked={focusSearchTopSites} onChange={setFocusSearchTopSites} ariaLabel={rows['focus-top-sites'].label} />
            </SettingsRow>
            <SettingsRow {...rowProps(rows, 'focus-web-suggestions')}>
              <Toggle checked={focusSearchWeb} onChange={setFocusSearchWeb} ariaLabel={rows['focus-web-suggestions'].label} />
            </SettingsRow>
          </>
        )}
        <SettingsRow {...rowProps(rows, 'focus-sites')}>
          <Toggle checked={focusSites} onChange={setFocusSites} ariaLabel={rows['focus-sites'].label} />
        </SettingsRow>
        <SettingsRow {...rowProps(rows, 'focus-tasks')}>
          <Toggle checked={focusTasks} onChange={setFocusTasks} ariaLabel={rows['focus-tasks'].label} />
        </SettingsRow>
        {focusTasks && !googleConnected && (
          <SettingsRow label={text.googleTasks.label} description={text.googleTasks.hint}>
            <Button variant="secondary" size="sm" onClick={() => onNavigate?.('accounts')}>
              {text.googleTasks.action}
            </Button>
          </SettingsRow>
        )}
      </div>

      {/* ── Panels ── */}
      <SettingsSection
        title={text.panels}
        action={(
          <Button variant="ghost" size="sm" onClick={toggleAllPanels}>
            {allOn ? text.hideAll : text.showAll}
          </Button>
        )}
      >
        <p className="settings-intro">{text.panelsNote}</p>
        <div className="settings-rows">
          {PANELS.map((p) => {
            const active = focusPanels[p.key] ?? true;
            const anchor = `focus-panel-${p.key}`;
            return (
              <SettingsRow
                key={p.key}
                {...rowProps(rows, anchor)}
                icon={<IconTile size="md" tone={active ? 'accent' : 'neutral'}>{p.icon}</IconTile>}
              >
                <Toggle
                  checked={active}
                  onChange={(v) => setFocusPanelEnabled(p.key, v)}
                  ariaLabel={rows[anchor].label}
                />
              </SettingsRow>
            );
          })}
        </div>
      </SettingsSection>

      {/* ── Background ── */}
      <SettingsSection>
        <div className="settings-rows">
          <SettingsRow {...rowProps(rows, 'focus-background')}>
            <SegmentedControl
              inline
              size="sm"
              ariaLabel={rows['focus-background'].label}
              options={rows['focus-background'].options}
              value={focusBgSync ? 'same' : tab}
              onChange={chooseBackground}
            />
          </SettingsRow>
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
            onApplyCustom={applyCustom}
            onClearCustom={clearCustom}
          />
        ))}
      </SettingsSection>

    </div>
  );
};
