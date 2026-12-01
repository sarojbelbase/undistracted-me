import React, { useState, useEffect, useCallback, useRef } from 'react';
import { TooltipBtn } from '../components/ui/TooltipBtn';
import { Popup } from '../components/ui/Popup';
import { createPortal } from 'react-dom';
import {
  XLg, PlusLg, DashLg,
  BoxArrowUpRight,
  InfoCircleFill, GearFill, ClockFill, CalendarEventFill,
} from 'react-bootstrap-icons';
import {
  BookmarkStarFill, Calendar3, HourglassSplit, ChatLeftQuoteFill,
  CalendarDateFill, WalletFill, MusicNoteBeamed, StickyFill,
  BalloonFill, StopwatchFill, BarChartFill, Grid3x3GapFill,
  Rss, GraphUpArrow, CloudSunFill, App, ListCheck,
} from 'react-bootstrap-icons';
import { WIDGET_REGISTRY } from './index';
import { CURRENT_PLATFORM } from '../constants/env';
import { MOMO_URL } from '../constants/urls';
import { PocketIcon } from '../assets/svg/PocketIcon';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { useProfilesStore } from '../profiles/useProfilesStore';
import { useActiveProfile } from '../profiles/activeProfile';
import { scopeInstanceToActiveProfile } from '../profiles/widgetVisibility';

// ─── Widget icon registry ─────────────────────────────────────────────────────
// config.js files store the icon as a STRING name (not a React component) so the
// eager WIDGET_REGISTRY (app/widgets/index.js) never imports `react-bootstrap-icons`.
// Only this lazy catalog resolves the name → component. Keep the map exhaustive
// over every widget config's `icon` value; unknown names fall back to `App`.
const WIDGET_ICONS = {
  BookmarkStarFill,
  Calendar3,
  ClockFill,
  HourglassSplit,
  ChatLeftQuoteFill,
  CalendarDateFill,
  CalendarEventFill,
  WalletFill,
  MusicNoteBeamed,
  StickyFill,
  BalloonFill,
  StopwatchFill,
  BarChartFill,
  Grid3x3GapFill,
  Rss,
  GraphUpArrow,
  CloudSunFill,
  PocketIcon,
  ListCheck,
};

const resolveWidgetIcon = (name) => WIDGET_ICONS[name] ?? App;

/** Returns 'full' | 'partial' | 'none' for the widget on the current platform. */
const getPlatformSupport = (widget) => {
  const p = widget.platforms?.[CURRENT_PLATFORM];
  if (!p) return 'full'; // no platforms key = fully supported everywhere
  if (p.supported === false) return 'none';
  if (p.supported === 'partial') return 'partial';
  // `supported: true` with limitations (e.g. RSS "background sync unavailable")
  // is still partial: the caveat should be surfaced, not silently dropped.
  if (p.supported === true && p.limitations?.length) return 'partial';
  return 'full';
};

const getLimitations = (widget) =>
  widget.platforms?.[CURRENT_PLATFORM]?.limitations ?? [];

// ─── Category config ───────────────────────────────────────────────────────────
const TABS = [
  { id: 'all', label: 'All' },
  { id: 'time', label: 'Time' },
  { id: 'planning', label: 'Planning' },
  { id: 'info', label: 'Info' },
  { id: 'tools', label: 'Tools' },
];

const CATEGORY_LABELS = {
  time: 'Time & Date',
  planning: 'Planning',
  info: 'Information',
  tools: 'Tools',
};
const CATEGORY_ICONS = {
  time: <ClockFill size={11} />,
  planning: <CalendarEventFill size={11} />,
  info: <InfoCircleFill size={11} />,
  tools: <GearFill size={11} />,
};
const CATEGORY_ORDER = ['time', 'planning', 'info', 'tools'];

// ─── Individual widget row ─────────────────────────────────────────────────────
const WidgetRow = ({ widget, count, onAdd, onRemove, support, limitations }) => {
  const isActive = count > 0 && support !== 'none';
  const disabled = support === 'none';
  const partial = support === 'partial';
  const Icon = resolveWidgetIcon(widget.icon);

  const descText = disabled
    ? 'Extension only: not available here'
    : widget.description;

  const [iconAnchor, setIconAnchor] = useState(null);
  const iconRef = useRef(null);

  let tooltipContent = null;
  if (disabled || partial) {
    if (widget.platforms) {
      tooltipContent = [];
      const order = ['extension', 'web', 'phone'];
      const platforms = Object.keys(widget.platforms).sort((a, b) => order.indexOf(a) - order.indexOf(b));

      platforms.forEach(plat => {
        const p = widget.platforms[plat];
        const name = plat.charAt(0).toUpperCase() + plat.slice(1);

        if (p.supported === true) {
          tooltipContent.push(`✅ ${name}: Supported`);
          if (p.limitations?.length) {
            p.limitations.forEach(l => tooltipContent.push(`    • ${l}`));
          }
        } else if (p.supported === false) {
          tooltipContent.push(`❌ ${name}: Not supported`);
        } else if (p.supported === 'partial') {
          tooltipContent.push(`⚠️ ${name}: Partial support`);
          if (p.limitations?.length) {
            p.limitations.forEach(l => tooltipContent.push(`    • ${l}`));
          }
        }
      });
    } else {
      tooltipContent = ['Not supported on this platform'];
    }
  }

  return (
    <li className={[
      'wc-row',
      isActive ? 'wc-row--active' : '',
      disabled ? 'wc-row--disabled' : '',
    ].filter(Boolean).join(' ')}>

      <span
        ref={iconRef}
        onMouseEnter={(e) => setIconAnchor(iconRef.current?.getBoundingClientRect() ?? null)}
        onMouseLeave={() => setIconAnchor(null)}
        className={[
          'wc-icon-box',
          isActive ? 'wc-icon-box--active' : '',
          partial ? 'wc-icon-box--partial' : ''
        ].filter(Boolean).join(' ')}
      >
        {Icon ? <Icon size={17} /> : null}
      </span>
      {tooltipContent && iconAnchor && (
        <Popup anchor={iconAnchor} preferAbove className="px-2.5 py-1.5">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {tooltipContent.map((line, i) => (
              <span key={i} style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--w-ink-2)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {line}
              </span>
            ))}
          </div>
        </Popup>
      )}

      <div className="wc-text">
        <span className="wc-label">{widget.title}</span>
        <span className="wc-desc">{descText}</span>
      </div>

      {/* Stepper: [−] count [+] */}
      <div className="wc-stepper">
        <TooltipBtn
          className="wc-stepper-btn wc-stepper-btn--remove"
          onClick={e => { e.stopPropagation(); if (!disabled) onRemove(); }}
          disabled={disabled || !isActive}
          tooltip={disabled ? 'Cannot remove (disabled)' : 'Remove one'}
          style={{ visibility: (isActive || disabled) ? 'visible' : 'hidden' }}
        >
          <DashLg size={12} />
        </TooltipBtn>

        <span className="wc-stepper-count" style={{ opacity: disabled ? 0.4 : 1, visibility: (isActive || disabled) ? 'visible' : 'hidden' }}>{count}</span>

        <TooltipBtn
          className={`wc-stepper-btn wc-stepper-btn--add${isActive ? ' wc-stepper-btn--add-active' : ''}`}
          onClick={e => { if (!disabled) onAdd(e); }}
          disabled={disabled}
          tooltip={disabled ? 'Not supported on this platform' : partial ? 'Add (limited support)' : 'Add to canvas'}
        >
          <PlusLg size={12} />
        </TooltipBtn>
      </div>
    </li>
  );
};

// ─── Main catalog ──────────────────────────────────────────────────────────────
export const WidgetCatalog = ({ instances, onAddInstance, onRemoveInstance, onClose }) => {
  const [activeTab, setActiveTab] = useState('all');
  const [phase, setPhase] = useState('entering'); // entering → open → leaving
  const [scopeMode, setScopeMode] = useState('all'); // 'all' | 'this' (P2-05)
  const prevFocusRef = useRef(null);
  const closeBtnRef = useRef(null);
  const dialogRef = useRef(null);
  const tabRefs = useRef([]);

  // Per-profile visibility state for "This profile" scoping (P2-05).
  const updateProfile = useProfilesStore((s) => s.updateProfile);
  const activeProfile = useActiveProfile();

  // Move focus into the drawer on open and restore it to the trigger on close,
  // so keyboard users aren't dumped to <body> after closing the catalog.
  useEffect(() => {
    prevFocusRef.current = document.activeElement;
    closeBtnRef.current?.focus();
    return () => {
      if (prevFocusRef.current && typeof prevFocusRef.current.focus === 'function') {
        prevFocusRef.current.focus();
      }
    };
  }, []);

  // Double-RAF: first frame mounts the DOM at initial state (translateX 100%),
  // second frame flips to open so the browser has a real "from" state to transition from.
  useEffect(() => {
    let id1, id2;
    id1 = requestAnimationFrame(() => {
      id2 = requestAnimationFrame(() => setPhase('open'));
    });
    return () => { cancelAnimationFrame(id1); cancelAnimationFrame(id2); };
  }, []);

  const handleClose = useCallback(() => {
    setPhase('leaving');
    setTimeout(onClose, 280);
  }, [onClose]);

  // Escape closes; Tab is trapped inside the drawer so keyboard focus can't
  // escape to the canvas behind it (the catalog is not a native showModal()).
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape') { handleClose(); return; }
      if (e.key !== 'Tab') return;
      const el = dialogRef.current;
      if (!el) return;
      const focusables = [...el.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      )].filter((n) => !n.disabled && n.getClientRects().length > 0);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [handleClose]);

  const countByType = (instances || []).reduce((acc, { type }) => {
    acc[type] = (acc[type] || 0) + 1; return acc;
  }, {});

  const removeLastOfType = (type) => {
    const last = (instances || []).findLast(i => i.type === type);
    if (last) onRemoveInstance(last.id);
  };

  // Add an instance of `type`, honouring the "This profile" scope (P2-05). When
  // scoping is on, the new instance is visible ONLY in the active profile: every
  // other profile (including Default) hides it via a materialized `visible` list.
  // `onAddInstance` returns the new instance id (see useWidgetInstancesStore).
  //
  // Reads fresh state via getState() at call time so "Add all" (which calls this
  // synchronously once per widget) never sees a stale profiles/instances
  // snapshot from the enclosing render.
  const addScoped = useCallback((type) => {
    const newId = onAddInstance(type);
    if (!newId || scopeMode !== 'this') return;
    const { profiles: freshProfiles, activeId } = useProfilesStore.getState();
    const active = freshProfiles.find((p) => p.id === activeId);
    if (!active || active.isDefault) return;
    const allIds = (useWidgetInstancesStore.getState().instances || []).map((i) => i.id);
    const next = scopeInstanceToActiveProfile(freshProfiles, newId, allIds, activeId);
    freshProfiles.forEach((p, i) => {
      if (next[i] !== p) updateProfile(p.id, { widgets: next[i].widgets });
    });
  }, [onAddInstance, scopeMode, updateProfile]);

  // "Add all" adds one instance of every supported widget not yet on the canvas;
  // "Remove all" clears every instance. Both are disabled when there's nothing to do.
  const missingWidgets = WIDGET_REGISTRY.filter(
    (w) => getPlatformSupport(w) !== 'none' && (countByType[w.type] || 0) === 0,
  );
  const canAddAll = missingWidgets.length > 0;
  const canRemoveAll = (instances || []).length > 0;

  const handleAddAll = () => missingWidgets.forEach((w) => addScoped(w.type));
  const handleRemoveAll = () => [...(instances || [])].forEach((i) => onRemoveInstance(i.id));

  const filteredWidgets = activeTab === 'all'
    ? WIDGET_REGISTRY
    : WIDGET_REGISTRY.filter(w => w.category === activeTab);

  // ARIA tabs keyboard contract for the category tabs.
  const onTabKeyDown = (e) => {
    const idx = TABS.findIndex((t) => t.id === activeTab);
    let next;
    if (e.key === 'ArrowRight') next = (idx + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TABS.length - 1;
    else return;
    e.preventDefault();
    setActiveTab(TABS[next].id);
    tabRefs.current[next]?.focus();
  };

  return createPortal(
    <>
      {/* ── Backdrop ── */}
      <div
        className={`wc-backdrop${phase === 'leaving' ? ' wc-backdrop--leaving' : ''}`}
        style={{ opacity: phase === 'open' ? 1 : 0, pointerEvents: 'none' }}
        aria-hidden="true"
      />

      {/* ── Drawer panel ── */}
      <dialog
        ref={dialogRef}
        open
        className={`wc-panel${phase === 'leaving' ? ' wc-panel--leaving' : ''}`}
        style={{ transform: phase === 'open' ? 'translateX(0)' : 'translateX(100%)' }}
        aria-label="Widget catalog"
        aria-modal="true"
      >
        {/* ── Header ── */}
        <div className="wc-header">
          <div className="wc-header-left">
            <span className="wc-title">Widgets</span>
          </div>

          <div className="wc-header-right" style={{ gap: 8 }}>
            <button
              className="wc-pill-btn"
              onClick={handleAddAll}
              disabled={!canAddAll}
              aria-label="Add every available widget"
            >
              Add all
            </button>
            <button
              className="wc-pill-btn wc-pill-btn--danger"
              onClick={handleRemoveAll}
              disabled={!canRemoveAll}
              aria-label="Remove all widgets"
            >
              Remove all
            </button>
            <button ref={closeBtnRef} className="wc-close-btn" onClick={handleClose} aria-label="Close (Esc)">
              <XLg size={11} />
            </button>
          </div>
        </div>

        {/* ── Category tabs ── */}
        <div role="tablist" className="wc-tabs" aria-label="Widget categories">
          {TABS.map((tab, i) => (
            <button
              key={tab.id}
              ref={(el) => { tabRefs.current[i] = el; }}
              role="tab"
              aria-selected={activeTab === tab.id}
              tabIndex={activeTab === tab.id ? 0 : -1}
              className={`wc-tab${activeTab === tab.id ? ' wc-tab--active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={onTabKeyDown}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* ── Add scope ── */}
        <div style={{ padding: '0 12px 10px' }}>
          <SegmentedControl
            inline
            size="sm"
            variant="subtle"
            ariaLabel="Add scope"
            options={[
              { label: 'This profile', value: 'this', disabled: !activeProfile || activeProfile.isDefault },
              { label: 'All profiles', value: 'all' },
            ]}
            value={scopeMode}
            onChange={setScopeMode}
          />
        </div>

        {/* ── Widget list ── */}
        <ul className="wc-list">
          {activeTab === 'all'
            ? CATEGORY_ORDER.map(cat => {
              const catWidgets = WIDGET_REGISTRY.filter(w => w.category === cat);
              return (
                <React.Fragment key={cat}>
                  <li className="wc-section-header" role="none">
                    <span className="wc-section-icon">{CATEGORY_ICONS[cat]}</span>
                    {CATEGORY_LABELS[cat]}
                  </li>
                  {catWidgets.map(w => {
                    const support = getPlatformSupport(w);
                    const limitations = getLimitations(w);
                    return (
                      <WidgetRow
                        key={w.type}
                        widget={w}
                        count={countByType[w.type] || 0}
                        onAdd={() => addScoped(w.type)}
                        onRemove={() => removeLastOfType(w.type)}
                        support={support}
                        limitations={limitations}
                      />
                    );
                  })}
                </React.Fragment>
              );
            })
            : filteredWidgets.map(w => {
              const support = getPlatformSupport(w);
              const limitations = getLimitations(w);
              return (
                <WidgetRow
                  key={w.type}
                  widget={w}
                  count={countByType[w.type] || 0}
                  onAdd={() => addScoped(w.type)}
                  onRemove={() => removeLastOfType(w.type)}
                  support={support}
                  limitations={limitations}
                />
              );
            })
          }
        </ul>
        <div className="wc-footer">
          <span className="wc-footer-hint">+ Add &nbsp;·&nbsp; − Remove from Canvas</span>
          <a
            href={MOMO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="wc-momo-link"
          >
            <BoxArrowUpRight size={9} /><span>Buy Me Momo</span>
          </a>
        </div>
      </dialog>
    </>,
    document.body
  );
};

