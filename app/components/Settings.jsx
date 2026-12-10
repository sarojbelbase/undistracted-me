/**
 * Settings: tabbed settings modal for Canvas mode.
 *
 * Tabs: General · Appearance · Notch · Date & time · Blocked Sites · Notifications · Focus Mode · Profiles · AI access · Data · Privacy · Accounts · About
 *
 * The dialog follows the shared "expanded" shell used by Pocket/Expense/etc.
 * (rail + main content): the tabs live in a vertical segmented-control rail on
 * the left and each tab's entries render as left-info / right-control rows.
 *
 * Props:
 *   onClose            () => void
 *   initialTab         'general' | 'appearance' | 'accounts'
 *   onPreviewLookAway  () => void  : closes modal + shows look-away overlay
 */

import { useState, useRef, useEffect, useCallback, Fragment } from 'react';
import { XLg, BellFill, CloudArrowUpFill, InfoCircleFill, ShieldLockFill, GearFill, PaletteFill, PersonFill, CalendarDateFill, ShieldFillCheck, LightningChargeFill, PipFill, PlayCircleFill } from '../icons';
import { ProfilesIcon } from '../assets/svg/ProfilesIcon';
import { Modal } from './ui/Modal';
import { Appearance } from './settings/Appearance';
import { Notch } from './settings/Notch';
import { General } from './settings/General';
import { Accounts } from './settings/Accounts';
import { Data } from './settings/Data';
import { About } from './settings/About';
import { Profiles } from './settings/Profiles';
import { Routines } from './settings/Routines';
import { Flows } from './settings/Flows';
import { AiConnections } from './settings/AiConnections';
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

// ─── Tab definitions ──────────────────────────────────────────────────────────

const TABS = [
  {
    id: 'general',
    label: 'General',
    icon: <GearFill size={14} />,
  },
  {
    id: 'appearance',
    label: 'Appearance',
    icon: <PaletteFill size={14} />,
  },
  {
    id: 'notch',
    label: 'Notch',
    icon: <PipFill size={14} />,
  },
  {
    id: 'dateTime',
    label: 'Date & time',
    icon: <CalendarDateFill size={14} />,
  },
  {
    id: 'blockedSites',
    label: 'Blocked Sites',
    icon: <ShieldLockFill size={14} />,
  },
  {
    id: 'notifications',
    label: 'Notifications',
    icon: <BellFill size={14} />,
  },
  {
    id: 'focusMode',
    label: 'Focus Mode',
    icon: <BullseyeFillIcon size={14} />,
  },
  ...(PROFILES_ENABLED_DEFAULT
    ? [{
        id: 'profiles',
        label: 'Profiles',
        icon: <ProfilesIcon size={14} />,
      }, {
        id: 'routines',
        label: 'Routines',
        icon: <LightningChargeFill size={14} />,
      }, {
        id: 'flows',
        label: 'Flows',
        icon: <PlayCircleFill size={14} />,
      }]
    : []),
  {
    id: 'ai',
    label: 'AI access',
    icon: <SparkIcon size={14} />,
  },
  {
    id: 'data',
    label: 'Data',
    icon: <CloudArrowUpFill size={14} />,
  },
  {
    id: 'privacy',
    label: 'Privacy & Permissions',
    icon: <ShieldFillCheck size={14} />,
  },
  {
    id: 'accounts',
    label: 'Accounts',
    icon: <PersonFill size={14} />,
  },
  {
    id: 'about',
    label: 'About',
    icon: <InfoCircleFill size={14} />,
  },
];

// Tabs pinned to the bottom of the rail (identity + meta), like other settings
// apps that keep "Accounts" / "About" at the foot of the sidebar.
const BOTTOM_TAB_IDS = ['accounts', 'about'];
const BOTTOM_START_INDEX = TABS.findIndex((t) => BOTTOM_TAB_IDS.includes(t.id));

// ─── Tab rail (vertical segmented control) ───────────────────────────────────

const TabRail = ({ active, onChange }) => {
  const tabRefs = useRef([]);
  // ARIA tabs keyboard contract for a vertical list: Up/Left and Down/Right move
  // between tabs, Home/End jump to the first/last.
  const onKeyDown = (e) => {
    const idx = TABS.findIndex((t) => t.id === active);
    let next;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (idx + 1) % TABS.length;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TABS.length - 1;
    else return;
    e.preventDefault();
    onChange(TABS[next].id);
    tabRefs.current[next]?.focus();
  };

  return (
    <nav className="settings-rail" role="tablist" aria-label="Settings sections">
      {TABS.map((tab, i) => {
        const isActive = tab.id === active;
        return (
          <Fragment key={tab.id}>
            {i === BOTTOM_START_INDEX && (
              <span className="settings-rail__spacer" aria-hidden="true" />
            )}
            <button
              ref={(el) => { tabRefs.current[i] = el; }}
              role="tab"
              type="button"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              className={`settings-rail__item${isActive ? ' settings-rail__item--active' : ''}`}
              onClick={() => onChange(tab.id)}
              onKeyDown={onKeyDown}
            >
              <span className="settings-rail__icon">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          </Fragment>
        );
      })}
    </nav>
  );
};

// ─── Main component ───────────────────────────────────────────────────────────

export const Settings = ({
  onClose,
  initialTab = DEFAULT_SETTINGS_TAB,
  onPreviewLookAway,
}) => {
  const [activeTab, setActiveTab] = useState(initialTab);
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
        <div className="pocket-modal__head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 10, flexShrink: 0,
              background: 'color-mix(in srgb, var(--w-accent) 12%, transparent)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <GearFillIcon size={18} color="var(--w-accent)" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--w-ink-1)', lineHeight: '1.2' }}>
                Settings
              </div>
              <div style={{ fontSize: 11, color: 'var(--w-ink-4)', marginTop: 2 }}>
                Customize your canvas experience
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            style={{
              flexShrink: 0, width: 26, height: 26,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'var(--panel-bg)',
              border: '1px solid var(--card-border)',
              borderRadius: '50%', cursor: 'pointer',
              color: 'var(--w-ink-3)',
              transition: 'background 0.15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--card-bg)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'var(--panel-bg)'; }}
          >
            <XLg size={10} />
          </button>
        </div>

        {/* ── Rail + content ── */}
        <div className="settings-expanded">
          <TabRail active={activeTab} onChange={setActiveTab} />

          <div className="pocket-main" style={{ position: 'relative' }}>
            <div
              ref={scrollRef}
              onScroll={updateScrollFade}
              className="settings-scroll"
              id={`settings-panel-${activeTab}`}
              role="tabpanel"
              aria-label={TABS.find(t => t.id === activeTab)?.label}
            >
              <div className="settings-panel">
                {activeTab === 'appearance' && <Appearance />}
                {activeTab === 'notch' && <Notch />}
                {activeTab === 'dateTime' && <DateTime />}
                {activeTab === 'general' && <General onPreviewLookAway={onPreviewLookAway} />}
                {activeTab === 'blockedSites' && <BlockedSites />}
                {activeTab === 'notifications' && <Notifications />}
                {activeTab === 'focusMode' && <FocusMode />}
                {activeTab === 'accounts' && <Accounts />}
                {activeTab === 'profiles' && PROFILES_ENABLED_DEFAULT && <Profiles />}
                {activeTab === 'routines' && PROFILES_ENABLED_DEFAULT && <Routines onOpenFlows={() => setActiveTab('flows')} />}
                {activeTab === 'flows' && PROFILES_ENABLED_DEFAULT && <Flows onOpenRoutines={() => setActiveTab('routines')} />}
                {activeTab === 'ai' && <AiConnections />}
                {activeTab === 'data' && <Data onNavigateToAccounts={() => setActiveTab('accounts')} />}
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
