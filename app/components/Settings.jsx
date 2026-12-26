/**
 * Settings: tabbed settings modal for Canvas mode.
 *
 * The dialog follows the shared "expanded" shell used by Pocket/Expense/etc.
 * (rail + main content): the tabs live in a vertical segmented-control rail on
 * the left, grouped by where a setting takes effect (settingsTabs.js), and each
 * tab's entries render as left-info / right-control rows. The search field in
 * the header finds any of them (SettingsSearch.jsx, searchIndex.js).
 *
 * Words live in settings/copy, one file per tab. Adding a setting: add its
 * entry under `rows` there and render the row with `rowProps` (copy/read.js).
 * Search finds it, and a unit test fails when only one of the two is done.
 *
 * Props:
 *   onClose            () => void
 *   initialTab         a tab id, or an old one (see resolveSettingsTarget)
 *   openRequest        changes each time a tab is asked for while open
 *   onPreviewLookAway  () => void  : closes modal + shows look-away overlay
 */

import { useState, useRef, useEffect, useCallback, Suspense } from 'react';
import { BellFill, GridFill, InfoCircleFill, ShieldLockFill, GearFill, PaletteFill, PersonFill, LightningChargeFill, PipFill, PlayCircleFill, PuzzleFill } from '../icons';
import { ProfilesIcon } from '../assets/svg/ProfilesIcon';
import { Modal } from './ui/Modal';
import { NeedsExtension } from './ui/NeedsExtension';
import { RailTabs } from './ui/RailTabs';
import { Appearance } from './settings/Appearance';
import { General } from './settings/General';
import { SettingsSearchField, SettingsSearchResults, useSettingsSearch } from './settings/SettingsSearch';
import { FOOT_START_INDEX, SETTINGS_GROUPS, SETTINGS_TABS, resolveSettingsTarget } from './settings/settingsTabs';
import { COPY } from './settings/copy';
import { shell } from './settings/copy/shell';
import { EXTENSION } from '../constants/copy';
import { isExtension } from '../utilities/isExtension';
import { SettingsJump, whereIs } from './settings/settingsLock';
import { revealSetting } from './settings/revealSetting';
import { DEFAULT_SETTINGS_TAB } from '../hooks/useSettingsPanel';
import { GearFillIcon } from '../assets/svg/GearFillIcon';
import { SparkIcon } from '../assets/svg/SparkIcon';
import { BullseyeFillIcon } from '../assets/svg/BullseyeFillIcon';
import { WidgetHeaderFull } from './ui/WidgetHeaderFull';
import '../styles/_settings.scss';
import { lazyPanel } from '../widgets/lazyPanel';

// ─── Tab bodies ───────────────────────────────────────────────────────────────
// General and Appearance are what Settings opens on, so they stay in this chunk.
// Every other tab loads on demand and is preloaded on hover or focus of its rail
// item: the light ones together, the four heavy ones each on their own.

const lightTab = (name) => lazyPanel(() => import('./settings/lightTabs'), name);

const LAZY_TABS = {
  widgets: lightTab('Widgets'),
  focusMode: lightTab('FocusMode'),
  blockedSites: lightTab('BlockedSites'),
  notch: lightTab('Notch'),
  notifications: lightTab('Notifications'),
  accounts: lightTab('Accounts'),
  about: lightTab('About'),
  profiles: lazyPanel(() => import('./settings/Profiles'), 'Profiles'),
  routines: lazyPanel(() => import('./settings/Routines'), 'Routines'),
  flows: lazyPanel(() => import('./settings/Flows'), 'Flows'),
  ai: lazyPanel(() => import('./settings/AiConnections'), 'AiConnections'),
};
const EAGER_TABS = { general: General, appearance: Appearance };

const bodyOf = (id) => EAGER_TABS[id] ?? LAZY_TABS[id].Component;
const preloadTab = (id) => LAZY_TABS[id]?.preload();

// Mounts once its Suspense boundary has the tab body ready, so the scroll fade
// is measured (and a searched setting looked up) in the real tab instead of the
// empty fallback. `onReady` may return a cleanup, like an effect.
const OnTabReady = ({ onReady }) => {
  useEffect(() => {
    let stop;
    const id = requestAnimationFrame(() => { stop = onReady(); });
    return () => {
      cancelAnimationFrame(id);
      stop?.();
    };
  }, [onReady]);
  return null;
};

// ─── Rail ─────────────────────────────────────────────────────────────────────

const ICON = 13;

const TAB_ICONS = {
  general: <GearFill size={ICON} />,
  appearance: <PaletteFill size={ICON} />,
  widgets: <GridFill size={ICON} />,
  focusMode: <BullseyeFillIcon size={ICON} />,
  blockedSites: <ShieldLockFill size={ICON} />,
  notch: <PipFill size={ICON} />,
  notifications: <BellFill size={ICON} />,
  profiles: <ProfilesIcon size={ICON} />,
  routines: <LightningChargeFill size={ICON} />,
  flows: <PlayCircleFill size={ICON} />,
  ai: <SparkIcon size={ICON} />,
  accounts: <PersonFill size={ICON} />,
  about: <InfoCircleFill size={ICON} />,
};

/** The note above a tab, as a place a search can land on. */
const NOTE_ANCHOR = 'needs-extension';
const NEEDS_EXTENSION = { icon: <PuzzleFill size={11} />, title: EXTENSION.needs };

/** What a tab says on the website and on phones, or nothing when it is the same there. */
const elsewhereOf = (id) => (isExtension() ? undefined : COPY[id].tab.elsewhere);

const buildTabs = () => SETTINGS_TABS.map((tab) => ({
  ...tab,
  icon: TAB_ICONS[tab.id],
  mark: elsewhereOf(tab.id)?.locked ? NEEDS_EXTENSION : undefined,
}));

// ─── Main component ───────────────────────────────────────────────────────────

export const Settings = ({
  onClose,
  initialTab = DEFAULT_SETTINGS_TAB,
  openRequest = 0,
  onPreviewLookAway,
}) => {
  // Where the dialog is: a tab, plus the one setting to land on when a link or a
  // search result named it. A new object each time, so picking the same setting
  // twice lands on it twice.
  const [target, setTarget] = useState(() => resolveSettingsTarget(initialTab));
  const activeTab = target.tab;
  const scrollRef = useRef(null);
  const [showScrollFade, setShowScrollFade] = useState(false);

  const search = useSettingsSearch({
    onPick: (entry) => {
      setTarget({ tab: entry.tab, setting: entry.id, fallback: entry.fallback });
      // A whole tab has no row to land on: its rail item says where you are.
      if (!entry.id) document.getElementById(`settings-tab-${entry.tab}`)?.focus();
    },
  });
  const { clear: clearSearch } = search;
  const searching = search.results !== null;

  const openTab = useCallback((id) => {
    clearSearch();
    setTarget(resolveSettingsTarget(id));
  }, [clearSearch]);

  // A locked setting leads to the one that decides about it.
  const jump = useCallback((anchor) => {
    const [tab] = whereIs(anchor);
    if (tab) setTarget({ tab, setting: anchor, fallback: null });
  }, []);

  // The command palette can ask for another tab while Settings is already open.
  const askedFor = useRef({ initialTab, openRequest });
  useEffect(() => {
    const asked = askedFor.current;
    if (asked.initialTab === initialTab && asked.openRequest === openRequest) return;
    askedFor.current = { initialTab, openRequest };
    openTab(initialTab);
  }, [initialTab, openRequest, openTab]);

  // Show a bottom fade only when the tab body is scrollable AND not yet at the
  // bottom: a subtle affordance that content continues below the fold.
  const updateScrollFade = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const canScroll = el.scrollHeight > el.clientHeight + 4;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
    setShowScrollFade(canScroll && !atBottom);
  }, []);

  // A tab that does nothing here still shows, so people see what the extension has.
  const [tabs] = useState(buildTabs);
  const elsewhere = elsewhereOf(activeTab);
  const locked = Boolean(elsewhere?.locked);

  const onTabReady = useCallback(() => {
    updateScrollFade();
    if (!target.setting) return undefined;
    // A greyed out row takes no focus: the note says why it is grey.
    const setting = locked ? NOTE_ANCHOR : target.setting;
    return revealSetting(scrollRef.current, setting, target.fallback);
  }, [target, locked, updateScrollFade]);

  const Body = bodyOf(activeTab);

  return (
    <Modal
      onClose={onClose}
      ariaLabel={shell.dialog.aria}
      className="pocket-modal-shell"
    >
      <div className="pocket-modal">
        {/* ── Header ── */}
        <WidgetHeaderFull
          className="pocket-modal__head"
          icon={<GearFillIcon size={16} />}
          title={shell.dialog.title}
          actions={<SettingsSearchField search={search} />}
          closeLabel={shell.dialog.close}
          onClose={onClose}
        />

        {/* ── Rail + content ── */}
        <div className="settings-expanded">
          <RailTabs
            tabs={tabs}
            groupLabels={SETTINGS_GROUPS}
            active={searching ? null : activeTab}
            onChange={openTab}
            ariaLabel={shell.dialog.sections}
            idPrefix="settings"
            spacerBefore={FOOT_START_INDEX}
            onPreload={preloadTab}
          />

          <div className="pocket-main">
            {searching && <SettingsSearchResults search={search} icons={TAB_ICONS} />}
            {/* Kept mounted behind the results, so clearing the search gives the
                tab back as it was. Keyed, so each tab opens at its top. */}
            <div
              key={activeTab}
              ref={scrollRef}
              onScroll={updateScrollFade}
              className="settings-scroll"
              hidden={searching}
              id={`settings-panel-${activeTab}`}
              role="tabpanel"
              aria-labelledby={`settings-tab-${activeTab}`}
            >
              <div className="settings-panel">
                {/* The panel shell is already visible, so no fallback. */}
                <Suspense fallback={null}>
                  {elsewhere && (
                    <NeedsExtension
                      anchor={NOTE_ANCHOR}
                      title={elsewhere.title}
                      text={elsewhere.text}
                    />
                  )}
                  <div className="settings-body" inert={locked}>
                    <SettingsJump.Provider value={jump}>
                      <Body
                        onPreviewLookAway={onPreviewLookAway}
                        onNavigate={openTab}
                        onOpenFlows={() => openTab('flows')}
                        onOpenRoutines={() => openTab('routines')}
                      />
                    </SettingsJump.Provider>
                  </div>
                  <OnTabReady onReady={onTabReady} />
                </Suspense>
              </div>
            </div>
            {showScrollFade && !searching && (
              <div className="settings-scroll-fade" aria-hidden="true" />
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};
