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
  const { tier, rows } = useWidgetSize();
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

  // The size decides how many events fit: 1 on a strip, 2 on the standard card.
  const MAX_VISIBLE = rows <= 2 ? rows : rows + 1; // 1 row: 1, standard card: 2, 3 rows: 4, ...
  const visibleEvents = upcomingEvents.slice(0, MAX_VISIBLE);

  // Full list (upcoming + past) for the "All Events" modal so past events are
  // viewable/deletable instead of being orphaned in storage with no UI path.
  const allEvents = useMemo(() => [...localEvents, ...gcalEvents], [localEvents, gcalEvents]);
  const hasPastEvents = useMemo(() => allEvents.some((e) => isPast(e)), [allEvents]);

  // Countdown-face pin: enumerate every countdown instance so pinning can ask
  // which face to target when more than one exists.
  const { countdownIds, isPinned, isPinnedElsewhere, pin, chooser } = usePinToCountdown(allEvents);

  const syncLabel = connected && ageLabel ? ageLabel : null;

  return (
    <>
      <BaseWidget className={`${compact ? 'p-2' : 'p-4'} flex flex-col gap-3`} onRemove={onRemove} settingsContent={<Settings />} settingsTitle={config.title}>
        {tier === 'xs' ? (
          <GlanceTile
            value={upcomingEvents[0]?.startTime ? fmt12(upcomingEvents[0].startTime).split(' ')[0] : upcomingEvents.length}
            label={upcomingEvents[0]?.startTime ? (fmt12(upcomingEvents[0].startTime).split(' ')[1] ?? 'next') : (upcomingEvents.length === 1 ? 'event' : 'events')}
            sub={upcomingEvents[0]?.title}
            onClick={() => setShowAll(true)}
            ariaLabel="All events"
          />
        ) : (<>

        {/* ── Header: title left · meta+refresh+add right ── */}
        {tier !== 's' && (
        <div className="flex items-center gap-2 shrink-0">
          <h3 className="w-heading leading-tight flex-1">{config.title}</h3>

          {/* Meta info: sync age · refresh (only when calendar is connected) */}
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="evt-sync-label">
              {syncLabel}
            </span>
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
          </div>

        </div>
        )}

        {/* ── Event list / empty state ── */}
        {loading && upcomingEvents.length === 0 ? (
          <EventSkeleton />
        ) : upcomingEvents.length === 0 ? (
          <EmptyState
            fill
            size="sm"
            icon={<CalendarEvent size={18} />}
            title={EMPTY_STATES.events.empty.title}
            text={EMPTY_STATES.events.empty.text}
          />
        ) : (
          <div className="flex-1 flex flex-col gap-3.5">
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
        )}

        {/* ── Footer ── */}
        <div className="flex items-center justify-between shrink-0 pt-0.5">
          {upcomingEvents.length > MAX_VISIBLE || hasPastEvents ? (
            <TintedChip size="md" onClick={() => setShowAll(true)} onMouseDown={e => e.stopPropagation()}>
              View All <ArrowRight size={13} />
            </TintedChip>
          ) : (
            <div />
          )}

          <TooltipBtn
            onClick={() => setShowCreate(true)}
            onMouseDown={e => e.stopPropagation()}
            tooltip="New event"
            aria-label="New event"
            className="evt-add-btn"
          >
            <PlusLg size={14} />
          </TooltipBtn>
        </div>
        </>)}

      </BaseWidget>

      {showCreate && <UnifiedAddDialog type="event" onClose={() => setShowCreate(false)} />}
      {showAll && <EventsExpandedView onClose={() => setShowAll(false)} settings={{ content: <Settings />, title: config.title }} />}
      {chooser && <CountdownPinChooser chooser={chooser} />}
    </>
  );
};
