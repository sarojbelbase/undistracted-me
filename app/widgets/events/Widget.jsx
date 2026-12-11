import { useState, useEffect, useMemo, useRef } from 'react';
import { PlusLg, ArrowRight, CalendarEvent } from '../../icons';
import { useWidgetSize } from '../WidgetSizeContext';
import { GlanceTile } from '../../components/ui/GlanceTile';
import { EmptyState } from '../../components/ui/EmptyState';
import { EMPTY_STATES } from '../../constants/emptyStates';

const EventSkeleton = () => (
  <div className="evt-skeleton">
    {[0, 1].map(i => (
      <div key={i} className="flex flex-col gap-1.5 animate-pulse">
        <div className="evt-skeleton__line" style={{ width: i === 0 ? '60%' : '48%', height: '0.75rem' }} />
        <div className="evt-skeleton__line" style={{ width: i === 0 ? '40%' : '32%', height: '0.625rem' }} />
      </div>
    ))}
  </div>
);
import { BaseWidget } from '../BaseWidget';
import { useEvents, useGoogleCalendar } from '../../hooks/useEvents';
import { todayStr } from '../../utilities';
import { useAgeLabel } from '../../hooks/useAgeLabel';
import { onClockTick } from '../../utilities/sharedClock';
import { UnifiedAddDialog } from '../../components/ui/UnifiedAddDialog';
import { EventsExpandedView } from './ExpandedView';
import { isPast, fmt12 } from './utils';
import { usePinToCountdown } from '../countdown/usePinToCountdown';
import { CountdownPinChooser } from '../countdown/CountdownPinChooser';
import config from './config';
import { EventRow } from '../../components/ui/EventRow';
import { TintedChip } from '../../components/ui/TintedChip';
import { RefreshIcon } from '../../assets/svg/RefreshIcon';
import { Settings } from './Settings';
import { TooltipBtn } from '../../components/ui/TooltipBtn';

export const Widget = ({ onRemove }) => {
  const { tier, rows, cols } = useWidgetSize();
  const compact = tier === 'xs' || tier === 's';
  const [localEvents, , removeEvent] = useEvents();
  const { gcalEvents, loading, connected, syncedAt, refresh } = useGoogleCalendar();
  const [showCreate, setShowCreate] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const ageLabel = useAgeLabel(syncedAt);
  const [now, setNow] = useState(() => new Date());
  const lastMinuteRef = useRef(now.getMinutes());

  // Tick every minute so past events disappear in real-time: uses shared clock
  useEffect(() => onClockTick(() => {
    const d = new Date();
    if (d.getMinutes() !== lastMinuteRef.current) {
      lastMinuteRef.current = d.getMinutes();
      setNow(d);
    }
  }), []);

  const today = todayStr();

  const upcomingEvents = useMemo(() => {
    const all = [...localEvents, ...gcalEvents];
    return all
      .filter(e => {
        if (!e.startDate) return true;
        if (!e.startTime) return e.startDate >= today;
        const cutoff = e.endTime
          ? new Date(`${e.endDate || e.startDate}T${e.endTime}`)
          // No end time → treat as live for 30 min after start (matches isLiveNow
          // in the All Events modal, so a no-end-time event doesn't vanish from
          // the widget face while still showing "in progress" in the modal).
          : new Date(new Date(`${e.startDate}T${e.startTime}`).getTime() + 30 * 60 * 1000);
        return cutoff > now;
      })
      .sort((a, b) => {
        const aKey = `${a.startDate || today}T${a.startTime || '99:99'}`;
        const bKey = `${b.startDate || today}T${b.startTime || '99:99'}`;
        return aKey.localeCompare(bKey);
      });
  }, [localEvents, gcalEvents, now, today]);

  // Whole rows only, by size (content spec): 2x1 one, 2x2 two, 3x2 three, 3x3 five.
  const MAX_VISIBLE = rows <= 1 ? 1 : rows === 2 ? (cols >= 3 ? 3 : 2) : 5;
  const visibleEvents = upcomingEvents.slice(0, MAX_VISIBLE);
  const strip = tier === 's' && rows === 1;

  // Full list (upcoming + past) for the "All Events" modal so past events are
  // viewable/deletable instead of being orphaned in storage with no UI path.
  const allEvents = useMemo(() => [...localEvents, ...gcalEvents], [localEvents, gcalEvents]);
  const hasPastEvents = useMemo(() => allEvents.some((e) => isPast(e)), [allEvents]);

  // Countdown-face pin: enumerate every countdown instance so pinning can ask
  // which face to target when more than one exists.
  const { countdownIds, isPinned, isPinnedElsewhere, pin, chooser } = usePinToCountdown(allEvents);

  const syncLabel = connected && ageLabel ? ageLabel : null;

  const hasMore = upcomingEvents.length > MAX_VISIBLE || hasPastEvents;
  // 3x2 has no room for a footer: "View all" moves up into the header instead.
  const footerFits = !(rows === 2 && cols >= 3);
  const firstTime = upcomingEvents[0]?.startTime ? fmt12(upcomingEvents[0].startTime) : null;
  const openAdd = () => setShowCreate(true);
  const addBtn = (
    <TooltipBtn
      onClick={openAdd}
      onMouseDown={e => e.stopPropagation()}
      tooltip="New event"
      aria-label="New event"
      className="evt-add-btn"
    >
      <PlusLg size={14} />
    </TooltipBtn>
  );
  const emptyAction = (
    <TintedChip size="md" onClick={openAdd} onMouseDown={e => e.stopPropagation()}>
      New event
    </TintedChip>
  );

  let body;
  if (tier === 'xs') {
    body = upcomingEvents.length === 0 ? (
      <GlanceTile
        value={<PlusLg size={22} />}
        label="Add event"
        onClick={openAdd}
        ariaLabel="New event"
      />
    ) : (
      <GlanceTile
        value={firstTime ? firstTime.split(' ')[0] : upcomingEvents.length}
        label={firstTime ? firstTime.split(' ')[1] : (upcomingEvents.length === 1 ? 'event' : 'events')}
        sub={upcomingEvents[0]?.title}
        onClick={() => setShowAll(true)}
        ariaLabel="All events"
      />
    );
  } else if (loading && upcomingEvents.length === 0) {
    body = <EventSkeleton />;
  } else if (upcomingEvents.length === 0) {
    body = strip ? (
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <span className="flex-1 min-w-0 truncate w-heading">{EMPTY_STATES.events.empty.title}</span>
        {addBtn}
      </div>
    ) : (
      <>
        <div className="flex items-center gap-2 shrink-0">
          <h3 className="w-heading leading-tight flex-1 truncate">{config.title}</h3>
        </div>
        <EmptyState
          fill
          size="sm"
          icon={<CalendarEvent size={18} />}
          title={EMPTY_STATES.events.empty.title}
          action={emptyAction}
        />
      </>
    );
  } else {
    const list = (
      <div className={`evw-list${rows >= 3 ? ' evw-list--tight' : ''} flex-1 min-h-0 flex flex-col gap-3 overflow-hidden`}>
        {visibleEvents.map(event => (
          <EventRow
            key={event.id}
            event={event}
            onRemove={removeEvent}
            onPin={countdownIds.length > 0 ? () => pin({ type: 'event', eventId: event.id }) : undefined}
            pinned={isPinned({ type: 'event', eventId: event.id })}
            pinnedElsewhere={isPinnedElsewhere({ type: 'event', eventId: event.id })}
          />
        ))}
      </div>
    );
    body = strip ? (
      <div className="flex items-center gap-3 flex-1 min-w-0">
        {list}
        {addBtn}
      </div>
    ) : (
      <>
        <div className="flex items-center gap-2 shrink-0">
          <h3 className="w-heading leading-tight flex-1 truncate">{config.title}</h3>
          {syncLabel && <span className="evt-sync-label">{syncLabel}</span>}
          {connected && (
            <TooltipBtn
              onClick={refresh}
              disabled={loading}
              tooltip="Refresh"
              aria-label="Refresh"
              className="flex items-center leading-none transition-opacity hover:opacity-50 cursor-pointer select-none shrink-0"
              style={{ color: 'var(--w-ink-4)' }}
            >
              <RefreshIcon spinning={loading} />
            </TooltipBtn>
          )}
          {!footerFits && hasMore && (
            <TintedChip onClick={() => setShowAll(true)} onMouseDown={e => e.stopPropagation()}>
              View all
            </TintedChip>
          )}
          {!footerFits && addBtn}
        </div>
        {list}
        {footerFits && (
          <div className="flex items-center justify-between shrink-0">
            {hasMore ? (
              <TintedChip size="md" onClick={() => setShowAll(true)} onMouseDown={e => e.stopPropagation()}>
                View all <ArrowRight size={13} />
              </TintedChip>
            ) : <div />}
            {addBtn}
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <style>{`.evw-list p, .evw-list a { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.evw-list > div { flex-shrink: 0; }
.evw-list .row-actions { position: absolute; right: 0; top: 50%; transform: translateY(-50%); padding-left: 0.5rem; background: linear-gradient(to right, transparent, var(--card-bg) 0.5rem); border-radius: 8px; }
.evw-list.evw-list--tight { gap: 0.5rem; }`}</style>
      <BaseWidget className={`${compact ? 'p-3' : 'p-4'} flex flex-col gap-3`} onRemove={onRemove} settingsContent={<Settings />} settingsTitle={config.title}>
        {body}
      </BaseWidget>

      {showCreate && <UnifiedAddDialog type="event" onClose={() => setShowCreate(false)} />}
      {showAll && <EventsExpandedView onClose={() => setShowAll(false)} settings={{ content: <Settings />, title: config.title }} />}
      {chooser && <CountdownPinChooser chooser={chooser} />}
    </>
  );
};
