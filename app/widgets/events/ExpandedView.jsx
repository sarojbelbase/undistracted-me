import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarEvent, PlusLg } from '../../icons';
import { ExpandedShell } from '../../components/ui/expanded/ExpandedShell';
import { SearchToolbar } from '../../components/ui/expanded/SearchToolbar';
import { RailItem } from '../../components/ui/expanded/RailItem';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { EMPTY_STATES } from '../../constants/emptyStates';
import { useEvents, useGoogleCalendar } from '../../hooks/useEvents';
import { todayStr } from '../../utilities';
import { UnifiedAddDialog } from '../../components/ui/UnifiedAddDialog';
import { Agenda } from './Agenda';
import { isOver, spanOf } from './agendaModel';
import { matches } from './agendaText';
import { GoogleIcon } from '../../assets/brand/icons';
import { EVENTS_COPY } from './copy';
import { usePinToCountdown } from '../countdown/usePinToCountdown';
import { CountdownPinChooser } from '../countdown/CountdownPinChooser';

const COPY = EVENTS_COPY.list;
const PAGE_SIZE = 50;

const startOf = (event) => spanOf(event, todayStr()).start;
const sortUpcoming = (a, b) => startOf(a) - startOf(b);
const sortPast = (a, b) => startOf(b) - startOf(a);

/**
 * EventsExpandedView: the full events library in the shared ExpandedShell.
 * Left rail: All + Local + Calendar. Main pane: search + add, then the agenda
 * (upcoming by day, soonest first, then the past). A row opens its details in place.
 */
export function EventsExpandedView({ onClose, settings }) {
  const [localEvents, , removeEvent] = useEvents();
  const { gcalEvents } = useGoogleCalendar();
  const [filter, setFilter] = useState(null);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState(null);
  const searchRef = useRef(null);

  // Debounce search (120 ms).
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 120);
    return () => clearTimeout(t);
  }, [query]);

  // Merge local + calendar with an explicit _source so the two are distinct.
  const allEvents = useMemo(() => {
    const local = localEvents.map((e) => ({ ...e, _source: e._source || 'local' }));
    const gcal = gcalEvents.map((e) => ({ ...e, _source: 'gcal' }));
    return [...local, ...gcal];
  }, [localEvents, gcalEvents]);

  // Countdown-face pin: enumerate every countdown instance so pinning can ask
  // which face to target when more than one exists.
  const { countdownIds, isPinned, isPinnedElsewhere, pin, chooser } = usePinToCountdown(allEvents);

  const { upcoming, past } = useMemo(() => {
    const up = [];
    const pa = [];
    const now = new Date();
    for (const e of allEvents) (isOver(e, now) ? pa : up).push(e);
    up.sort(sortUpcoming);
    pa.sort(sortPast);
    return { upcoming: up, past: pa };
  }, [allEvents]);

  const countBySource = useMemo(() => {
    const m = { local: 0, calendar: 0 };
    for (const e of allEvents) m[e._source === 'gcal' ? 'calendar' : 'local'] += 1;
    return m;
  }, [allEvents]);

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const matchSource = (e) => {
      if (!filter) return true;
      return filter === 'calendar' ? e._source === 'gcal' : e._source !== 'gcal';
    };
    const matchQuery = (e) => !q || matches(e, q);
    return {
      upcoming: upcoming.filter((e) => matchSource(e) && matchQuery(e)),
      past: past.filter((e) => matchSource(e) && matchQuery(e)),
    };
  }, [upcoming, past, filter, debouncedQuery]);

  const searching = debouncedQuery.trim().length > 0;
  const total = allEvents.length;
  const totalFiltered = filtered.upcoming.length + filtered.past.length;

  const visibleUpcoming = filtered.upcoming.slice(0, visible);
  const pastBudget = Math.max(0, visible - visibleUpcoming.length);
  const visiblePast = filtered.past.slice(0, pastBudget);
  const hasMore = totalFiltered > visible;

  const title = searching
    ? COPY.found
    : filter === 'local'
      ? COPY.own
      : filter === 'calendar'
        ? COPY.google
        : EVENTS_COPY.open;
  const countText = searching ? COPY.results(totalFiltered) : `${totalFiltered}`;

  const pickFilter = (id) => {
    setFilter(id);
    setVisible(PAGE_SIZE);
  };
  const clearSearch = () => {
    setQuery('');
    setDebouncedQuery('');
  };

  const inSource = filter ? allEvents.filter((e) => (e._source === 'gcal') === (filter === 'calendar')) : allEvents;

  // An own event can be counted down to, once there is a countdown to do it.
  const pinProps = (event) => {
    const entry = { type: 'event', eventId: event.id };
    return {
      onPin: countdownIds.length > 0 ? () => pin(entry) : undefined,
      pinned: isPinned(entry),
      pinnedElsewhere: isPinnedElsewhere(entry),
    };
  };

  const rail = (
    <nav className="pocket-rail" aria-label={COPY.sources}>
      <RailItem active={filter === null} onClick={() => pickFilter(null)} label={COPY.every} count={total} />
      <RailItem
        active={filter === 'local'}
        onClick={() => pickFilter('local')}
        icon={<CalendarEvent size={14} />}
        label={COPY.own}
        count={countBySource.local}
      />
      <RailItem
        active={filter === 'calendar'}
        onClick={() => pickFilter('calendar')}
        icon={<GoogleIcon size={14} />}
        label={COPY.google}
        count={countBySource.calendar}
      />
    </nav>
  );

  const toolbar = (
    <SearchToolbar
      query={query}
      onQueryChange={setQuery}
      onClear={clearSearch}
      onAdd={() => setShowCreate(true)}
      title={title}
      count={countText}
      placeholder={COPY.search}
      searchRef={searchRef}
      addLabel="Add"
      addIcon={<PlusLg size={13} />}
    />
  );

  const renderEmpty = () => {
    if (total === 0) {
      return (
        <EmptyState
          icon={<CalendarEvent size={22} />}
          title={EMPTY_STATES.events.empty.title}
          text={EMPTY_STATES.events.empty.text}
          action={
            <Button variant="primary" size="sm" onClick={() => setShowCreate(true)}>
              {EVENTS_COPY.form.submit}
            </Button>
          }
        />
      );
    }
    if (searching) {
      return (
        <EmptyState
          title={COPY.noResults(debouncedQuery)}
          action={
            <Button variant="ghost" size="sm" onClick={clearSearch}>
              {COPY.clear}
            </Button>
          }
        />
      );
    }
    return <EmptyState icon={<CalendarEvent size={22} />} {...(filter === 'calendar' ? COPY.noGoogle : COPY.noOwn)} />;
  };

  return (
    <>
      <ExpandedShell
        ariaLabel="Events"
        icon={<CalendarEvent size={16} />}
        title="Events"
        count={total}
        onClose={onClose}
        searchRef={searchRef}
        libraryLabel="Sources"
        settings={settings}
        rail={rail}
        toolbar={toolbar}
      >
        {visibleUpcoming.length === 0 && visiblePast.length === 0 ? (
          renderEmpty()
        ) : (
          <>
            <div className="pocket-expanded__list">
              <Agenda
                upcoming={visibleUpcoming}
                past={visiblePast}
                all={searching ? null : inSource}
                onEdit={setEditing}
                onRemove={removeEvent}
                pinProps={pinProps}
              />
            </div>
            {hasMore && (
              <div className="pocket-load-more">
                <Button variant="ghost" size="sm" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                  {COPY.more}
                </Button>
              </div>
            )}
          </>
        )}
      </ExpandedShell>

      {showCreate && <UnifiedAddDialog type="event" onClose={() => setShowCreate(false)} />}
      {editing && <UnifiedAddDialog type="event" initial={editing} onClose={() => setEditing(null)} />}
      {chooser && <CountdownPinChooser chooser={chooser} />}
    </>
  );
}
