import { useState, useMemo, useRef } from 'react';
import {
  Grid3x3GapFill, Check2, CheckCircleFill, Globe, PuzzleFill, Search, XLg, BoxArrowUpRight,
  ClockFill, StopwatchFill, CalendarEventFill, WalletFill, CloudSunFill, BookmarkStarFill,
} from '../icons';
import { ExpandedShell } from '../components/ui/expanded/ExpandedShell';
import { RailItem } from '../components/ui/expanded/RailItem';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { QuantityStepper } from '../components/ui/QuantityStepper';
import { ConfirmButton } from '../components/ui/ConfirmButton';
import { EmptyState } from '../components/ui/EmptyState';
import { GetExtension } from '../components/ui/NeedsExtension';
import { WIDGET_REGISTRY } from './index';
import { WidgetPreview } from './catalog/WidgetPreview';
import { CATALOG_GROUPS, bucketWidgets, matchesQuery } from './catalog/groups';
import { CATALOG_COPY as COPY } from './catalog/copy';
import { runsHere } from './runsHere';
import { MOMO_URL } from '../constants/urls';
import '../styles/_widget-catalog.scss';

/** Where a widget works, for the line on its card. */
const worksOf = (widget) => {
  if (widget.outside === 'no') return { Icon: PuzzleFill, text: COPY.works.extension };
  if (widget.outside === 'part') return { Icon: Globe, text: COPY.outside[widget.type] };
  return { Icon: Check2, text: COPY.works.everywhere };
};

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
// does, where it works and one control. The stepper carries the count on your
// new tab, so the card shows it once. A widget that does nothing here can still
// be taken away, if it came from another place.
const WidgetCard = ({ widget, count, onAdd, onRemove }) => {
  const here = runsHere(widget);
  const active = count > 0 && here;
  const works = worksOf(widget);

  return (
    <li
      className={['wc-row', 'wc-card', active ? 'wc-card--active' : '', here ? '' : 'wc-card--elsewhere']
        .filter(Boolean).join(' ')}
    >
      <div className="wc-card__well">
        <WidgetPreview type={widget.type} w={widget.w} h={widget.h} />
      </div>

      <div className="wc-card__body">
        <h4 className="wc-card__title">{widget.title}</h4>
        <p className="wc-card__desc">{COPY.about[widget.type]}</p>
        <p className="wc-card__works">
          <works.Icon size={11} aria-hidden="true" />
          <span>{works.text}</span>
        </p>
      </div>

      <div className="wc-card__foot">
        {here || count > 0 ? (
          <QuantityStepper
            value={count}
            max={here ? undefined : count}
            emptyLabel={COPY.stepper.add}
            label={COPY.stepper.aria(widget.title)}
            incrementLabel={here ? COPY.stepper.add : COPY.works.extension}
            decrementLabel={COPY.stepper.remove}
            onIncrement={onAdd}
            onDecrement={onRemove}
          />
        ) : <GetExtension variant="secondary" size="sm" />}
      </div>
    </li>
  );
};

// ─── Widget place ──────────────────────────────────────────────────────────────
// The universal expanded view, composed as a gallery rather than a list:
//
//   header   Widget place · how many are added
//   rail     All · Added · the six categories, each with its count
//   toolbar  search
//   body     sections of preview cards, a short line on what each group is for
//   footer   bulk actions, a running count, Done
export const WidgetCatalog = ({ instances, onAddInstance, onRemoveInstance, onClose }) => {
  const [tab, setTab] = useState('all'); // 'all' | 'canvas' | <group id>
  const [query, setQuery] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const searchRef = useRef(null);

  const list = instances || [];
  const countByType = useMemo(
    () => list.reduce((acc, { type }) => { acc[type] = (acc[type] || 0) + 1; return acc; }, {}),
    [list],
  );

  const removeLastOfType = (type) => {
    const last = list.findLast((i) => i.type === type);
    if (last) onRemoveInstance(last.id);
  };

  // "Add all" adds one of every widget that runs here and is not on the page yet.
  const missingWidgets = WIDGET_REGISTRY.filter(
    (w) => runsHere(w) && (countByType[w.type] || 0) === 0,
  );
  const canAddAll = missingWidgets.length > 0;
  const canRemoveAll = list.length > 0;

  const handleAdd = (w) => { onAddInstance(w.type); setAnnouncement(COPY.announce.added(w.title)); };
  const handleRemove = (w) => { removeLastOfType(w.type); setAnnouncement(COPY.announce.removed(w.title)); };
  const handleAddAll = () => {
    missingWidgets.forEach((w) => onAddInstance(w.type));
    setAnnouncement(COPY.announce.addedMany(missingWidgets.length));
  };
  const handleRemoveAll = () => {
    [...list].forEach((i) => onRemoveInstance(i.id));
    setAnnouncement(COPY.announce.removedAll);
  };

  // ── What the body shows ────────────────────────────────────────────────────
  const q = query.trim();
  const buckets = useMemo(() => bucketWidgets(WIDGET_REGISTRY), []);
  const groupCounts = Object.fromEntries(
    buckets.map((b) => [b.group.id, b.widgets.length]),
  );
  const pick = (id) => { setQuery(''); setTab(id); };

  const rail = (
    <nav className="pocket-rail" aria-label={COPY.railAria}>
      <RailItem
        active={!q && tab === 'all'}
        onClick={() => pick('all')}
        icon={<Grid3x3GapFill size={13} />}
        label={COPY.all}
        count={WIDGET_REGISTRY.length}
      />
      <RailItem
        active={!q && tab === 'canvas'}
        onClick={() => pick('canvas')}
        icon={<CheckCircleFill size={13} />}
        label={COPY.added}
        count={list.length}
      />
      <div className="pocket-rail__title">{COPY.categories}</div>
      {CATALOG_GROUPS.map((g) => {
        const Icon = GROUP_ICONS[g.id];
        return (
          <RailItem
            key={g.id}
            active={!q && tab === g.id}
            onClick={() => pick(g.id)}
            icon={<Icon size={13} />}
            label={COPY.groups[g.id].label}
            count={groupCounts[g.id] ?? 0}
          />
        );
      })}
      <div className="pocket-rail__footer">
        <a href={MOMO_URL} target="_blank" rel="noopener noreferrer" className="wc-rail-link">
          <BoxArrowUpRight size={10} />
          <span>{COPY.buyMomo}</span>
        </a>
      </div>
    </nav>
  );

  let sections;
  if (q) {
    const found = WIDGET_REGISTRY.filter((w) => matchesQuery(w, q));
    sections = found.length
      ? [{ id: 'results', title: COPY.results, blurb: COPY.matching(found.length, q), widgets: found }]
      : [];
  } else if (tab === 'canvas') {
    // What you already have: one flat gallery (still in group order), not six
    // thin sections.
    const mine = buckets
      .flatMap((b) => b.widgets)
      .filter((w) => (countByType[w.type] || 0) > 0);
    sections = mine.length
      ? [{ id: 'canvas', title: COPY.added, widgets: mine }]
      : [];
  } else {
    sections = buckets
      .filter((b) => tab === 'all' || b.group.id === tab)
      .map((b) => ({ id: b.group.id, title: COPY.groups[b.group.id].label, widgets: b.widgets }));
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
                <Button variant="bare" type="button" className="wc-clear" aria-label={COPY.clearSearch} onClick={() => setQuery('')}>
                  <XLg size={12} />
                </Button>
              ) : null
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery(''); }
            }}
            placeholder={COPY.search}
            aria-label={COPY.search}
          />
        </div>

      </div>
    </div>
  );

  const footer = (
    <div className="um-expanded-foot">
      <span className="um-expanded-foot__summary">
        {missingWidgets.length === 0
          ? COPY.allAdded
          : COPY.moreToAdd(missingWidgets.length)}
      </span>
      <span className="um-expanded-foot__spacer" />
      <ConfirmButton
        danger
        label={COPY.removeAllAria}
        onConfirm={handleRemoveAll}
        disabled={!canRemoveAll}
        className="um-btn um-btn--ghost um-btn--md"
      >
        {COPY.removeAll}
      </ConfirmButton>
      <Button variant="secondary" size="md" onClick={handleAddAll} disabled={!canAddAll}>
        {COPY.addAll}
      </Button>
      <Button variant="primary" size="md" onClick={onClose}>
        {COPY.done}
      </Button>
    </div>
  );

  let body;
  if (sections.length === 0) {
    body = q ? (
      <EmptyState title={COPY.noResults.title} text={COPY.noResults.text} />
    ) : (
      <EmptyState
        title={COPY.empty.title}
        action={<Button variant="secondary" size="md" onClick={() => setTab('all')}>{COPY.browse}</Button>}
      />
    );
  } else {
    body = sections.map((section) => (
      <section key={section.id} className="wc-section" aria-labelledby={`wc-sec-${section.id}`}>
        <header className="wc-section__head">
          <h3 id={`wc-sec-${section.id}`} className="wc-section__title">{section.title}</h3>
          {section.blurb && <span className="wc-section__blurb">{section.blurb}</span>}
        </header>
        <ul className="wc-grid">
          {section.widgets.map((w) => (
            <WidgetCard
              key={w.type}
              widget={w}
              count={countByType[w.type] || 0}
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
      ariaLabel={COPY.title}
      className="wc-shell"
      icon={<Grid3x3GapFill size={16} />}
      title={COPY.title}
      count={COPY.count(list.length)}
      libraryLabel={COPY.categories}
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
