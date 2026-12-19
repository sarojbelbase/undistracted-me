import React, { useState, useCallback, useMemo, useRef } from 'react';
import {
  Grid3x3GapFill, CheckCircleFill, Search, XLg, BoxArrowUpRight,
  ClockFill, StopwatchFill, CalendarEventFill, WalletFill, CloudSunFill, BookmarkStarFill,
} from '../icons';
import { ExpandedShell } from '../components/ui/expanded/ExpandedShell';
import { RailItem } from '../components/ui/expanded/RailItem';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { QuantityStepper } from '../components/ui/QuantityStepper';
import { ConfirmButton } from '../components/ui/ConfirmButton';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { EmptyState } from '../components/ui/EmptyState';
import { Popup } from '../components/ui/Popup';
import { WIDGET_REGISTRY } from './index';
import { WidgetPreview } from './catalog/WidgetPreview';
import { CATALOG_GROUPS, bucketWidgets, matchesQuery } from './catalog/groups';
import { CURRENT_PLATFORM } from '../constants/env';
import { MOMO_URL } from '../constants/urls';
import { useProfilesStore } from '../profiles/useProfilesStore';
import { useActiveProfile } from '../profiles/activeProfile';
import { scopeInstanceToActiveProfile } from '../profiles/widgetVisibility';
import { useWidgetInstancesStore } from '../store/useWidgetInstancesStore';
import '../styles/_widget-catalog.scss';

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

/** Per-platform support lines shown when a widget is limited or unavailable here. */
const supportLines = (widget) => {
  if (!widget.platforms) return ['Not supported on this platform'];
  const order = ['extension', 'web', 'phone'];
  const lines = [];
  Object.keys(widget.platforms)
    .sort((a, b) => order.indexOf(a) - order.indexOf(b))
    .forEach((plat) => {
      const p = widget.platforms[plat];
      const name = plat.charAt(0).toUpperCase() + plat.slice(1);
      if (p.supported === true) lines.push(`${name}: Supported`);
      else if (p.supported === false) lines.push(`${name}: Not supported`);
      else if (p.supported === 'partial') lines.push(`${name}: Partial support`);
      (p.limitations ?? []).forEach((l) => lines.push(`    • ${l}`));
    });
  return lines;
};

/** One honest sentence for a widget this platform cannot run. */
const unavailableNote = (widget) =>
  widget.platforms?.extension?.supported === true && CURRENT_PLATFORM !== 'extension'
    ? 'Only in the browser extension.'
    : 'Not available on this platform.';

const GROUP_ICONS = {
  time: ClockFill,
  focus: StopwatchFill,
  plan: CalendarEventFill,
  money: WalletFill,
  info: CloudSunFill,
  links: BookmarkStarFill,
};

// ─── One widget card ───────────────────────────────────────────────────────────
// A preview of what the widget looks like (at its real shape), then what it
// does, then one control. The stepper carries the count on your canvas, so the
// card shows it once.
const WidgetCard = ({ widget, count, support, onAdd, onRemove }) => {
  const unavailable = support === 'none';
  const limited = support === 'partial';
  const active = count > 0 && !unavailable;

  const [chipAnchor, setChipAnchor] = useState(null);
  const chipRef = useRef(null);
  const showSupport = () => setChipAnchor(chipRef.current?.getBoundingClientRect() ?? null);
  const hideSupport = () => setChipAnchor(null);

  return (
    <li
      className={['wc-row', 'wc-card', active ? 'wc-card--active' : '', unavailable ? 'wc-card--unavailable' : '']
        .filter(Boolean).join(' ')}
    >
      <div className="wc-card__well">
        <WidgetPreview type={widget.type} w={widget.w} h={widget.h} />

        {(limited || unavailable) && (
          <Button variant="bare"
            ref={chipRef}
            type="button"
            className="wc-chip wc-chip--platform"
            onMouseEnter={showSupport}
            onMouseLeave={hideSupport}
            onFocus={showSupport}
            onBlur={hideSupport}
            aria-label={`${widget.title}: ${unavailable ? 'not available' : 'limited support'} on this platform`}
          >
            {unavailable ? 'Unavailable' : 'Limited'}
          </Button>
        )}
      </div>

      {chipAnchor && (
        <Popup anchor={chipAnchor} preferAbove className="px-2.5 py-1.5">
          <div className="wc-support">
            {supportLines(widget).map((line, i) => <span key={i}>{line}</span>)}
          </div>
        </Popup>
      )}

      <div className="wc-card__body">
        <h4 className="wc-card__title">{widget.title}</h4>
        <p className="wc-card__desc">{unavailable ? unavailableNote(widget) : widget.description}</p>
      </div>

      <div className="wc-card__foot">
        <QuantityStepper
          value={count}
          disabled={unavailable}
          emptyLabel="Add"
          label={`${widget.title} on canvas`}
          incrementLabel={unavailable ? 'Not available on this platform' : limited ? 'Add (limited support)' : 'Add to canvas'}
          decrementLabel="Remove one"
          onIncrement={onAdd}
          onDecrement={onRemove}
        />
      </div>
    </li>
  );
};

// ─── Widgets dialog ────────────────────────────────────────────────────────────
// The universal expanded view, composed as a gallery rather than a list:
//
//   header   Widgets · how many are on your canvas
//   rail     All · On canvas · the six categories, each with its count
//   toolbar  search · where new widgets go
//   body     sections of preview cards, a short line on what each group is for
//   footer   bulk actions, a running count, Done
export const WidgetCatalog = ({ instances, onAddInstance, onRemoveInstance, onClose }) => {
  const [tab, setTab] = useState('all'); // 'all' | 'canvas' | <group id>
  const [query, setQuery] = useState('');
  const [scopeMode, setScopeMode] = useState('all'); // 'all' | 'this'
  const [announcement, setAnnouncement] = useState('');
  const searchRef = useRef(null);

  // Per-profile visibility state for "This profile" scoping.
  const updateProfile = useProfilesStore((s) => s.updateProfile);
  const activeProfile = useActiveProfile();

  const list = instances || [];
  const countByType = useMemo(
    () => list.reduce((acc, { type }) => { acc[type] = (acc[type] || 0) + 1; return acc; }, {}),
    [list],
  );

  const removeLastOfType = (type) => {
    const last = list.findLast((i) => i.type === type);
    if (last) onRemoveInstance(last.id);
  };

  // Add an instance of `type`, honouring the "This profile" scope. When scoping
  // is on, the new instance is visible ONLY in the active profile: every other
  // profile (including Default) hides it via a materialized `visible` list.
  // `onAddInstance` returns the new instance id (see useWidgetInstancesStore).
  //
  // Reads fresh state via getState() at call time so "Add all" (which calls this
  // synchronously once per widget) never sees a stale snapshot.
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

  // "Add all" adds one instance of every supported widget not yet on the canvas.
  const missingWidgets = WIDGET_REGISTRY.filter(
    (w) => getPlatformSupport(w) !== 'none' && (countByType[w.type] || 0) === 0,
  );
  const canAddAll = missingWidgets.length > 0;
  const canRemoveAll = list.length > 0;

  const handleAdd = (w) => { addScoped(w.type); setAnnouncement(`${w.title} added.`); };
  const handleRemove = (w) => { removeLastOfType(w.type); setAnnouncement(`${w.title} removed.`); };
  const handleAddAll = () => {
    missingWidgets.forEach((w) => addScoped(w.type));
    setAnnouncement(`${missingWidgets.length} widgets added.`);
  };
  const handleRemoveAll = () => {
    [...list].forEach((i) => onRemoveInstance(i.id));
    setAnnouncement('All widgets removed.');
  };

  // ── What the body shows ────────────────────────────────────────────────────
  const q = query.trim();
  const buckets = useMemo(() => bucketWidgets(WIDGET_REGISTRY), []);
  const groupCounts = Object.fromEntries(
    buckets.map((b) => [b.group.id, b.widgets.length]),
  );
  const pick = (id) => { setQuery(''); setTab(id); };

  const rail = (
    <nav className="pocket-rail" aria-label="Widget categories">
      <RailItem
        active={!q && tab === 'all'}
        onClick={() => pick('all')}
        icon={<Grid3x3GapFill size={13} />}
        label="All"
        count={WIDGET_REGISTRY.length}
      />
      <RailItem
        active={!q && tab === 'canvas'}
        onClick={() => pick('canvas')}
        icon={<CheckCircleFill size={13} />}
        label="On canvas"
        count={list.length}
      />
      <div className="pocket-rail__title">Categories</div>
      {CATALOG_GROUPS.map((g) => {
        const Icon = GROUP_ICONS[g.id];
        return (
          <RailItem
            key={g.id}
            active={!q && tab === g.id}
            onClick={() => pick(g.id)}
            icon={<Icon size={13} />}
            label={g.label}
            count={groupCounts[g.id] ?? 0}
          />
        );
      })}
      <div className="pocket-rail__footer">
        <a href={MOMO_URL} target="_blank" rel="noopener noreferrer" className="wc-rail-link">
          <BoxArrowUpRight size={10} />
          <span>Buy Me Momo</span>
        </a>
      </div>
    </nav>
  );

  let sections;
  if (q) {
    const found = WIDGET_REGISTRY.filter((w) => matchesQuery(w, q));
    sections = found.length
      ? [{ id: 'results', title: 'Results', blurb: `${found.length} matching “${q}”`, widgets: found }]
      : [];
  } else if (tab === 'canvas') {
    // What you already have: one flat gallery (still in group order), not six
    // thin sections.
    const mine = buckets
      .flatMap((b) => b.widgets)
      .filter((w) => (countByType[w.type] || 0) > 0);
    sections = mine.length
      ? [{ id: 'canvas', title: 'On your canvas', blurb: 'Use + to add another copy, − to remove one.', widgets: mine }]
      : [];
  } else {
    sections = buckets
      .filter((b) => tab === 'all' || b.group.id === tab)
      .map((b) => ({ id: b.group.id, title: b.group.label, blurb: b.group.blurb, widgets: b.widgets }));
  }

  const toolbar = (
    <div className="wc-toolbar">
      <div className="wc-toolbar__top">
        <div className="wc-toolbar__search">
          <Input
            pill
            ref={searchRef}
            icon={<Search size={13} />}
            suffix={
              query ? (
                <Button variant="bare" type="button" className="wc-clear" aria-label="Clear search" onClick={() => setQuery('')}>
                  <XLg size={12} />
                </Button>
              ) : null
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery(''); }
            }}
            placeholder="Search widgets"
            aria-label="Search widgets"
          />
        </div>

        <div className="wc-toolbar__scope">
          <span className="wc-toolbar__scope-label">Add to</span>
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
      </div>
    </div>
  );

  const footer = (
    <div className="um-expanded-foot">
      <span className="um-expanded-foot__summary">
        {missingWidgets.length === 0
          ? 'Every widget is on your canvas'
          : `${missingWidgets.length} more to add`}
      </span>
      <span className="um-expanded-foot__spacer" />
      <ConfirmButton
        danger
        label="Remove all widgets"
        onConfirm={handleRemoveAll}
        disabled={!canRemoveAll}
        className="um-btn um-btn--ghost um-btn--md"
      >
        Remove all
      </ConfirmButton>
      <Button variant="secondary" size="md" onClick={handleAddAll} disabled={!canAddAll}>
        Add all
      </Button>
      <Button variant="primary" size="md" onClick={onClose}>
        Done
      </Button>
    </div>
  );

  let body;
  if (sections.length === 0) {
    body = q ? (
      <EmptyState title="No widgets found" text={`Nothing matches “${q}”. Try another word.`} />
    ) : (
      <EmptyState
        title="Your canvas is empty"
        text="Add a widget and it will show up here."
        action={<Button variant="secondary" size="md" onClick={() => setTab('all')}>Browse widgets</Button>}
      />
    );
  } else {
    body = sections.map((section) => (
      <section key={section.id} className="wc-section" aria-labelledby={`wc-sec-${section.id}`}>
        <header className="wc-section__head">
          <h3 id={`wc-sec-${section.id}`} className="wc-section__title">{section.title}</h3>
          <span className="wc-section__blurb">{section.blurb}</span>
        </header>
        <ul className="wc-grid">
          {section.widgets.map((w) => (
            <WidgetCard
              key={w.type}
              widget={w}
              count={countByType[w.type] || 0}
              support={getPlatformSupport(w)}
              onAdd={() => handleAdd(w)}
              onRemove={() => handleRemove(w)}
            />
          ))}
        </ul>
      </section>
    ));
  }

  return (
    <ExpandedShell
      ariaLabel="Widgets"
      className="wc-shell"
      icon={<Grid3x3GapFill size={16} />}
      title="Widgets"
      count={`${list.length} on canvas`}
      onClose={onClose}
      rail={rail}
      toolbar={toolbar}
      footer={footer}
      searchRef={searchRef}
    >
      <div className="wc-body">
        {body}
      </div>
      <div className="sr-only" aria-live="polite">{announcement}</div>
    </ExpandedShell>
  );
};
