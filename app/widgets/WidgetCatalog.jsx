import React, { useState, useCallback, useMemo, useRef } from 'react';
import {
  PlusLg, BoxArrowUpRight, Grid3x3GapFill,
  ClockFill, CalendarEventFill, InfoCircleFill, GearFill,
} from '../icons';
import { ExpandedShell } from '../components/ui/expanded/ExpandedShell';
import { RailItem } from '../components/ui/expanded/RailItem';
import { SearchToolbar } from '../components/ui/expanded/SearchToolbar';
import { IconTile } from '../components/ui/IconTile';
import { QuantityStepper } from '../components/ui/QuantityStepper';
import { ConfirmButton } from '../components/ui/ConfirmButton';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { EmptyState } from '../components/ui/EmptyState';
import { Popup } from '../components/ui/Popup';
import { WIDGET_REGISTRY } from './index';
import { resolveWidgetIcon } from './widgetIcons';
import { CURRENT_PLATFORM } from '../constants/env';
import { MOMO_URL } from '../constants/urls';
import { useProfilesStore } from '../profiles/useProfilesStore';
import { useActiveProfile } from '../profiles/activeProfile';
import { scopeInstanceToActiveProfile } from '../profiles/widgetVisibility';
import { useWidgetInstancesStore } from '../store/useWidgetInstancesStore';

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

// ─── Categories ────────────────────────────────────────────────────────────────
const CATEGORY_ORDER = ['time', 'planning', 'info', 'tools'];
const CATEGORY_LABELS = {
  time: 'Time & Date',
  planning: 'Planning',
  info: 'Information',
  tools: 'Tools',
};
const CATEGORY_ICONS = {
  time: ClockFill,
  planning: CalendarEventFill,
  info: InfoCircleFill,
  tools: GearFill,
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
      if (p.supported === true) lines.push(`✅ ${name}: Supported`);
      else if (p.supported === false) lines.push(`❌ ${name}: Not supported`);
      else if (p.supported === 'partial') lines.push(`⚠️ ${name}: Partial support`);
      (p.limitations ?? []).forEach((l) => lines.push(`    • ${l}`));
    });
  return lines;
};

// ─── One widget row ────────────────────────────────────────────────────────────
const WidgetRow = ({ widget, count, support, onAdd, onRemove }) => {
  const disabled = support === 'none';
  const partial = support === 'partial';
  const active = count > 0 && !disabled;
  const Icon = resolveWidgetIcon(widget.icon);

  const [badgeAnchor, setBadgeAnchor] = useState(null);
  const badgeRef = useRef(null);
  const showSupport = () => setBadgeAnchor(badgeRef.current?.getBoundingClientRect() ?? null);
  const hideSupport = () => setBadgeAnchor(null);

  return (
    <li
      className={['um-list-row', 'wc-row', active ? 'wc-row--active' : '', disabled ? 'wc-row--disabled' : '']
        .filter(Boolean).join(' ')}
    >
      <IconTile size="lg" tone="neutral">{Icon ? <Icon size={16} /> : null}</IconTile>

      <div className="wc-row__text">
        <span className="wc-row__title">
          {widget.title}
          {(partial || disabled) && (
            <button
              ref={badgeRef}
              type="button"
              className="wc-row__badge"
              onMouseEnter={showSupport}
              onMouseLeave={hideSupport}
              onFocus={showSupport}
              onBlur={hideSupport}
              aria-label={`${widget.title}: ${disabled ? 'not available' : 'limited support'} on this platform`}
            >
              {disabled ? 'Unavailable' : 'Limited'}
            </button>
          )}
        </span>
        <span className="wc-row__desc">
          {disabled ? 'Extension only: not available here' : widget.description}
        </span>
      </div>

      {badgeAnchor && (
        <Popup anchor={badgeAnchor} preferAbove className="px-2.5 py-1.5">
          <div className="wc-support">
            {supportLines(widget).map((line, i) => <span key={i}>{line}</span>)}
          </div>
        </Popup>
      )}

      <QuantityStepper
        value={count}
        disabled={disabled}
        label={`${widget.title} on canvas`}
        incrementLabel={partial ? 'Add (limited support)' : 'Add to canvas'}
        decrementLabel="Remove one"
        onIncrement={onAdd}
        onDecrement={onRemove}
      />
    </li>
  );
};

// ─── Widgets dialog ────────────────────────────────────────────────────────────
// The universal expanded view (same shell as Pocket and Expenses): categories in
// the rail, search + "Add all" in the toolbar, the list in the body. It replaces
// the old right-hand drawer and keeps everything the drawer did: per-category
// browsing, add / remove one, Add all, Remove all, the "This profile" / "All
// profiles" add scope, platform support details, and the Buy Me Momo link.
export const WidgetCatalog = ({ instances, onAddInstance, onRemoveInstance, onClose }) => {
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [scopeMode, setScopeMode] = useState('all'); // 'all' | 'this'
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
  const handleAddAll = () => missingWidgets.forEach((w) => addScoped(w.type));
  const handleRemoveAll = () => [...list].forEach((i) => onRemoveInstance(i.id));

  // A typed query searches every widget; otherwise the rail category applies.
  const q = query.trim().toLowerCase();
  const visible = WIDGET_REGISTRY.filter((w) => {
    if (q) return `${w.title} ${w.description ?? ''}`.toLowerCase().includes(q);
    return category === 'all' || w.category === category;
  });
  const onCanvasIn = (widgets) => widgets.reduce((n, w) => n + (countByType[w.type] || 0), 0);

  const renderRow = (w) => (
    <WidgetRow
      key={w.type}
      widget={w}
      count={countByType[w.type] || 0}
      support={getPlatformSupport(w)}
      onAdd={() => addScoped(w.type)}
      onRemove={() => removeLastOfType(w.type)}
    />
  );

  const title = q ? 'Search results' : category === 'all' ? 'All widgets' : CATEGORY_LABELS[category];

  const rail = (
    <nav className="pocket-rail" aria-label="Widget categories">
      <RailItem
        active={category === 'all' && !q}
        onClick={() => { setCategory('all'); setQuery(''); }}
        icon={<Grid3x3GapFill size={13} />}
        label="All"
        count={WIDGET_REGISTRY.length}
      />
      {CATEGORY_ORDER.map((cat) => {
        const Icon = CATEGORY_ICONS[cat];
        return (
          <RailItem
            key={cat}
            active={category === cat && !q}
            onClick={() => { setCategory(cat); setQuery(''); }}
            icon={<Icon size={13} />}
            label={CATEGORY_LABELS[cat]}
            count={WIDGET_REGISTRY.filter((w) => w.category === cat).length}
          />
        );
      })}

      <div className="pocket-rail__footer wc-rail-footer">
        <ConfirmButton
          danger
          label="Remove all widgets"
          onConfirm={handleRemoveAll}
          disabled={!canRemoveAll}
          className="um-btn um-btn--ghost um-btn--sm wc-rail-footer__btn"
        >
          Remove all
        </ConfirmButton>
        <a href={MOMO_URL} target="_blank" rel="noopener noreferrer" className="wc-rail-footer__link">
          <BoxArrowUpRight size={10} />
          <span>Buy Me Momo</span>
        </a>
      </div>
    </nav>
  );

  const toolbar = (
    <SearchToolbar
      query={query}
      onQueryChange={setQuery}
      onClear={() => setQuery('')}
      onAdd={handleAddAll}
      addDisabled={!canAddAll}
      addLabel="Add all"
      addIcon={<PlusLg size={13} />}
      title={title}
      count={`${visible.length} ${visible.length === 1 ? 'widget' : 'widgets'} · ${onCanvasIn(visible)} on canvas`}
      placeholder="Search widgets"
      searchRef={searchRef}
      trailing={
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
      }
    />
  );

  let body;
  if (visible.length === 0) {
    body = (
      <EmptyState
        title="No widgets found"
        text={`Nothing matches “${query.trim()}”. Try another word.`}
      />
    );
  } else if (category === 'all' && !q) {
    // Grouped by category so the unfiltered view still reads as a catalogue.
    body = CATEGORY_ORDER.map((cat) => {
      const group = visible.filter((w) => w.category === cat);
      if (group.length === 0) return null;
      return (
        <section key={cat} className="wc-group">
          <h3 className="wc-group__title">{CATEGORY_LABELS[cat]}</h3>
          <ul className="wc-list">{group.map(renderRow)}</ul>
        </section>
      );
    });
  } else {
    body = <ul className="wc-list">{visible.map(renderRow)}</ul>;
  }

  return (
    <ExpandedShell
      ariaLabel="Widgets"
      icon={<Grid3x3GapFill size={16} />}
      title="Widgets"
      count={list.length}
      onClose={onClose}
      rail={rail}
      toolbar={toolbar}
      searchRef={searchRef}
      libraryLabel="Categories"
    >
      {body}
    </ExpandedShell>
  );
};
