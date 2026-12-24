/**
 * Focus Mode: every Focus Mode setting in one place: search, tasks, panels and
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
 * link. It is the `focusBg` setting (see utilities/wallpaper.js), so an open
 * Focus Mode follows it at once. With the Solid widget style its colors are the
 * background, so the control gives way to a line that says so.
 *
 * The words are in copy/focusMode.js.
 *
 * Canvas mode: uses var(--w-*) CSS tokens only.
 */

import { useEffect, useState } from 'react';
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
import { dropHistoryAccess, hasHistoryAccess, requestHistoryAccess } from '../../utilities/browserHistory';
import { readHeap } from '../../utilities/memory';
import { SettingsSection } from '../ui/SettingsSection';
import { IconTile } from '../ui/IconTile';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Button } from '../ui/Button';
import { CanvasBackgroundPicker } from './CanvasBackgroundPicker';
import { isExtension } from '../../utilities/isExtension';
import { ownFocusBg, sceneFor } from '../../utilities/wallpaper';
import { rowProps } from './copy/read';
import { focusMode } from './copy/focusMode';

const { rows, text } = focusMode;

// ─── Panels ───────────────────────────────────────────────────────────────────

const PANELS = [
  { key: 'pomodoro', icon: <ClockFill size={13} /> },
  { key: 'event', icon: <CalendarEvent size={13} /> },
  { key: 'occasion', icon: <Gift size={13} /> },
  { key: 'stock', icon: <GraphUp size={13} /> },
  { key: 'spotify', icon: <MusicNoteBeamed size={13} /> },
];

// ─── Main export ─────────────────────────────────────────────────────────────

export const FocusMode = ({ onNavigate }) => {
  // Search
  const focusSearchBar = useSettingsStore((s) => s.focusSearchBar ?? true);
  const setFocusSearchBar = useSettingsStore((s) => s.setFocusSearchBar);
  const focusSearchTopSites = useSettingsStore((s) => s.focusSearchTopSites ?? true);
  const setFocusSearchTopSites = useSettingsStore((s) => s.setFocusSearchTopSites);
  const focusSearchWeb = useSettingsStore((s) => s.focusSearchWeb ?? true);
  const setFocusSearchWeb = useSettingsStore((s) => s.setFocusSearchWeb);
  const searchHistory = useSettingsStore((s) => s.searchHistory === true);
  const setSearchHistory = useSettingsStore((s) => s.setSearchHistory);
  // The permission can be missing while the setting is on: taken back in the
  // browser, say. Null until the browser has answered.
  const [historyGranted, setHistoryGranted] = useState(null);
  useEffect(() => {
    let alive = true;
    hasHistoryAccess().then((granted) => { if (alive) setHistoryGranted(granted); });
    return () => { alive = false; };
  }, []);
  // On asks the browser for the history permission; no means it stays off.
  const toggleHistory = async (on) => {
    if (!on) {
      setSearchHistory(false);
      await dropHistoryAccess();
      return;
    }
    const granted = await requestHistoryAccess();
    setHistoryGranted(granted);
    setSearchHistory(granted);
  };

  // Sites and memory
  const focusSites = useSettingsStore((s) => s.focusSites ?? true);
  const setFocusSites = useSettingsStore((s) => s.setFocusSites);
  const focusHeap = useSettingsStore((s) => s.focusHeap === true);
  const setFocusHeap = useSettingsStore((s) => s.setFocusHeap);
  const heapReadable = readHeap() !== null;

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
  const canvasBg = useSettingsStore((s) => s.canvasBg);
  const focusBg = useSettingsStore((s) => s.focusBg);
  const setFocusBg = useSettingsStore((s) => s.setFocusBg);
  // Image link was chosen and there is no link yet, so nothing has changed so far.
  const [askLink, setAskLink] = useState(false);
  const type = focusBg?.type ?? 'same';
  const bgChoice = askLink ? 'custom' : type === 'default' ? 'photo' : type;
  const cardStyle = useSettingsStore((s) => s.cardStyle);
  const solid = cardStyle === 'solid';
  const isPicture = sceneFor({ canvasBg }, 'canvas').kind === 'image';
  // Retro has a plain ground here too, the others show the default photo.
  const bgHint = bgChoice === 'same' && !isPicture ? (cardStyle === 'retro' ? 'retro' : 'noPhoto') : bgChoice;

  const chooseBackground = (choice) => {
    const next = choice === 'same' ? { ...focusBg, type: 'same' } : ownFocusBg({ canvasBg, focusBg }, choice);
    setAskLink(!next);
    if (next) setFocusBg(next);
  };
  const changeBackground = (next) => {
    setAskLink(false);
    setFocusBg(next);
  };

  return (
    <div className="settings-stack">

      {/* ── Search and tasks ── */}
      <div className="settings-rows">
        <SettingsRow {...rowProps(rows, 'focus-search-bar')}>
          <Toggle checked={focusSearchBar} onChange={setFocusSearchBar} ariaLabel={rows['focus-search-bar'].label} />
        </SettingsRow>
        {focusSearchBar && (
          <>
            <SettingsRow {...rowProps(rows, 'focus-top-sites')}>
              <Toggle
                checked={isExtension() && focusSearchTopSites}
                onChange={setFocusSearchTopSites}
                ariaLabel={rows['focus-top-sites'].label}
                disabled={!isExtension()}
              />
            </SettingsRow>
            <SettingsRow {...rowProps(rows, 'focus-web-suggestions')}>
              <Toggle checked={focusSearchWeb} onChange={setFocusSearchWeb} ariaLabel={rows['focus-web-suggestions'].label} />
            </SettingsRow>
          </>
        )}
        {/* Outside the search bar's rows: Cmd+K reads history too. */}
        <SettingsRow {...rowProps(rows, 'focus-history')}>
          <Toggle
            checked={isExtension() && searchHistory && historyGranted !== false}
            onChange={toggleHistory}
            ariaLabel={rows['focus-history'].label}
            disabled={!isExtension()}
          />
        </SettingsRow>
        <SettingsRow {...rowProps(rows, 'focus-sites')}>
          <Toggle checked={focusSites} onChange={setFocusSites} ariaLabel={rows['focus-sites'].label} />
        </SettingsRow>
        <SettingsRow {...rowProps(rows, 'focus-heap')}>
          <Toggle
            checked={heapReadable && focusHeap}
            onChange={setFocusHeap}
            ariaLabel={rows['focus-heap'].label}
            disabled={!heapReadable}
          />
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
          <SettingsRow {...rowProps(rows, 'focus-background', solid ? 'solid' : bgHint)}>
            {solid ? (
              <Button variant="secondary" size="sm" onClick={() => onNavigate?.('appearance')}>
                {text.openAppearance}
              </Button>
            ) : (
              <SegmentedControl
                inline
                size="sm"
                ariaLabel={rows['focus-background'].label}
                options={rows['focus-background'].options}
                value={bgChoice}
                onChange={chooseBackground}
              />
            )}
          </SettingsRow>
          {!solid && bgChoice !== 'same' && (
            <div className="settings-row-extra">
              <CanvasBackgroundPicker key={bgChoice} type={bgChoice} value={focusBg} onChange={changeBackground} />
            </div>
          )}
        </div>
      </SettingsSection>

    </div>
  );
};
