/**
 * Settings: tabbed settings modal for Canvas mode.
 *
 * Tabs: General · Appearance · Date & time · Notifications · Focus Mode · Blocked sites · Notch · Profiles · Routines · Flows · AI access · Data · Privacy · Accounts · About
 *
 * The dialog follows the shared "expanded" shell used by Pocket/Expense/etc.
 * (rail + main content): the tabs live in a vertical segmented-control rail on
 * the left and each tab's entries render as left-info / right-control rows.
 *
 * Props:
 *   onClose            () => void
 *   initialTab         'general' | 'appearance' | 'accounts'
 *   initialAccount     'google' | 'spotify' : service selected in the Accounts tab
 *   onPreviewLookAway  () => void  : closes modal + shows look-away overlay
 */

import { useState, useRef, useEffect, useCallback, Suspense } from 'react';
import { BellFill, CloudArrowUpFill, InfoCircleFill, ShieldLockFill, GearFill, PaletteFill, PersonFill, CalendarDateFill, ShieldFillCheck, LightningChargeFill, PipFill, PlayCircleFill } from '../icons';
import { ProfilesIcon } from '../assets/svg/ProfilesIcon';
import { Modal } from './ui/Modal';
import { RailTabs } from './ui/RailTabs';
import { Appearance } from './settings/Appearance';
import { Notch } from './settings/Notch';
import { General } from './settings/General';
import { Accounts } from './settings/Accounts';
import { Data } from './settings/Data';
import { About } from './settings/About';
import { BlockedSites } from './settings/BlockedSites';
import { Notifications } from './settings/Notifications';
import { DateTime } from './settings/DateTime';
import { Privacy } from './settings/Privacy';
import { FocusMode } from './settings/FocusMode';
import { DEFAULT_SETTINGS_TAB } from '../hooks/useSettingsPanel';
import { PROFILES_ENABLED_DEFAULT } from '../profiles/defaults';
import { GearFillIcon } from '../assets/svg/GearFillIcon';
import { SparkIcon } from '../assets/svg/SparkIcon';
import { BullseyeFillIcon } from '../assets/svg/BullseyeFillIcon';
import { WidgetHeaderFull } from './ui/WidgetHeaderFull';
import '../styles/_settings.scss';
import { lazyPanel } from '../widgets/lazyPanel';

// ─── Lazy tabs ────────────────────────────────────────────────────────────────
// Profiles (with Profile Studio), Routines, Flows and AI access are the heavy
// tabs and only needed when opened: each loads on demand and is preloaded on
// hover or focus of its rail item. General and Appearance stay in this chunk.

const LAZY_TABS = {
  profiles: lazyPanel(() => import('./settings/Profiles'), 'Profiles'),
  routines: lazyPanel(() => import('./settings/Routines'), 'Routines'),
  flows: lazyPanel(() => import('./settings/Flows'), 'Flows'),
  ai: lazyPanel(() => import('./settings/AiConnections'), 'AiConnections'),
};
const Profiles = LAZY_TABS.profiles.Component;
const Routines = LAZY_TABS.routines.Component;
const Flows = LAZY_TABS.flows.Component;
const AiConnections = LAZY_TABS.ai.Component;

const preloadTab = (id) => LAZY_TABS[id]?.preload();

// Mounts once its Suspense boundary has the lazy tab ready, so the scroll fade
// is measured against the real tab body instead of the empty fallback.
const OnTabReady = ({ onReady }) => {
  useEffect(() => {
    const id = requestAnimationFrame(onReady);
    return () => cancelAnimationFrame(id);
  }, [onReady]);
  return null;
};

// ─── Tab definitions ──────────────────────────────────────────────────────────

const ICON = 13;

const TABS = [
  { id: 'general', group: 'basics', label: 'General', icon: <GearFill size={ICON} /> },
  { id: 'appearance', group: 'basics', label: 'Appearance', icon: <PaletteFill size={ICON} /> },
  { id: 'dateTime', group: 'basics', label: 'Date & time', icon: <CalendarDateFill size={ICON} /> },
  { id: 'notifications', group: 'basics', label: 'Notifications', icon: <BellFill size={ICON} /> },
  { id: 'focusMode', group: 'focus', label: 'Focus Mode', icon: <BullseyeFillIcon size={ICON} /> },
  { id: 'blockedSites', group: 'focus', label: 'Blocked sites', icon: <ShieldLockFill size={ICON} /> },
  { id: 'notch', group: 'focus', label: 'Notch', icon: <PipFill size={ICON} /> },
  ...(PROFILES_ENABLED_DEFAULT
    ? [
        { id: 'profiles', group: 'automate', label: 'Profiles', icon: <ProfilesIcon size={ICON} /> },
        { id: 'routines', group: 'automate', label: 'Routines', icon: <LightningChargeFill size={ICON} /> },
        { id: 'flows', group: 'automate', label: 'Flows', icon: <PlayCircleFill size={ICON} /> },
      ]
    : []),
  { id: 'ai', group: 'automate', label: 'AI access', icon: <SparkIcon size={ICON} /> },
  { id: 'data', group: 'data', label: 'Data', icon: <CloudArrowUpFill size={ICON} /> },
  { id: 'privacy', group: 'data', label: 'Privacy', icon: <ShieldFillCheck size={ICON} /> },
  { id: 'accounts', group: 'bottom', label: 'Accounts', icon: <PersonFill size={ICON} /> },
  { id: 'about', group: 'bottom', label: 'About', icon: <InfoCircleFill size={ICON} /> },
];

// Tabs pinned to the bottom of the rail (identity + meta), like other settings
// apps that keep "Accounts" / "About" at the foot of the sidebar.
const BOTTOM_TAB_IDS = ['accounts', 'about'];
const BOTTOM_START_INDEX = TABS.findIndex((t) => BOTTOM_TAB_IDS.includes(t.id));

// ─── Main component ───────────────────────────────────────────────────────────

export const Settings = ({
  onClose,
  initialTab = DEFAULT_SETTINGS_TAB,
  initialAccount,
  onPreviewLookAway,
}) => {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [accountId, setAccountId] = useState(initialAccount ?? 'google');
  const scrollRef = useRef(null);
  const [showScrollFade, setShowScrollFade] = useState(false);

  // Show a bottom fade only when the tab body is scrollable AND not yet at the
  // bottom: a subtle affordance that content continues below the fold.
  const updateScrollFade = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const canScroll = el.scrollHeight > el.clientHeight + 4;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
    setShowScrollFade(canScroll && !atBottom);
  }, []);

  useEffect(() => {
    // Re-measure after the tab body renders (layout may not be settled yet).
    const id = requestAnimationFrame(updateScrollFade);
    return () => cancelAnimationFrame(id);
  }, [activeTab, updateScrollFade]);

  return (
    <Modal
      onClose={onClose}
      ariaLabel="Canvas settings"
      className="pocket-modal-shell"
    >
      <div className="pocket-modal">
        {/* ── Header ── */}
        <WidgetHeaderFull
          className="pocket-modal__head"
          icon={<GearFillIcon size={16} />}
          title="Settings"
          closeLabel="Close settings"
          onClose={onClose}
        />

        {/* ── Rail + content ── */}
        <div className="settings-expanded">
          <RailTabs
            tabs={TABS}
            active={activeTab}
            onChange={setActiveTab}
            ariaLabel="Settings sections"
            idPrefix="settings"
            spacerBefore={BOTTOM_START_INDEX}
            onPreload={preloadTab}
          />

          <div className="pocket-main">
            <div
              ref={scrollRef}
              onScroll={updateScrollFade}
              className="settings-scroll"
              id={`settings-panel-${activeTab}`}
              role="tabpanel"
              aria-labelledby={`settings-tab-${activeTab}`}
            >
              <div className="settings-panel">
                {activeTab === 'appearance' && <Appearance />}
                {activeTab === 'notch' && <Notch />}
                {activeTab === 'dateTime' && <DateTime />}
                {activeTab === 'general' && <General onPreviewLookAway={onPreviewLookAway} />}
                {activeTab === 'blockedSites' && <BlockedSites />}
                {activeTab === 'notifications' && <Notifications />}
                {activeTab === 'focusMode' && <FocusMode />}
                {activeTab === 'accounts' && <Accounts accountId={accountId} onAccountChange={setAccountId} onNavigate={setActiveTab} />}
                {/* Lazy tabs: the panel shell is already visible, so no fallback. */}
                {LAZY_TABS[activeTab] && (
                  <Suspense fallback={null}>
                    {activeTab === 'profiles' && PROFILES_ENABLED_DEFAULT && <Profiles />}
                    {activeTab === 'routines' && PROFILES_ENABLED_DEFAULT && <Routines onOpenFlows={() => setActiveTab('flows')} />}
                    {activeTab === 'flows' && PROFILES_ENABLED_DEFAULT && <Flows onOpenRoutines={() => setActiveTab('routines')} />}
                    {activeTab === 'ai' && <AiConnections />}
                    <OnTabReady onReady={updateScrollFade} />
                  </Suspense>
                )}
                {activeTab === 'data' && <Data onNavigateToAccounts={() => { setAccountId('google'); setActiveTab('accounts'); }} />}
                {activeTab === 'privacy' && <Privacy />}
                {activeTab === 'about' && <About />}
              </div>
            </div>
            {showScrollFade && (
              <div className="settings-scroll-fade" aria-hidden="true" />
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};
