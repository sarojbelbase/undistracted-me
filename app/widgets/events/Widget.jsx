import { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useWidgetSize } from '../WidgetSizeContext';
import { GlanceTile } from '../../components/ui/GlanceTile';
import { useFitRows } from './useFitRows';
import { PlusLg, ArrowRight, CalendarEvent } from '../../icons';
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
import { UnifiedAddDialogPanel } from '../../components/ui/lazyUnifiedAddDialog';
import { isPast, fmt12, isLiveNow } from './utils';
import { usePinToCountdown } from '../countdown/usePinToCountdown';
import { CountdownPinChooser } from '../countdown/CountdownPinChooser';
import config from './config';
import { EventRow } from '../../components/ui/EventRow';
import { TintedChip } from '../../components/ui/TintedChip';
import { RefreshIcon } from '../../assets/svg/RefreshIcon';
import { lazyPanel } from '../lazyPanel';
import { TooltipBtn } from '../../components/ui/TooltipBtn';

const ExpandedPanel = lazyPanel(() => import('./ExpandedView'), 'EventsExpandedView');
const EventsExpandedView = ExpandedPanel.Component;

const SettingsPanel = lazyPanel(() => import('./Settings'), 'Settings');
const Settings = SettingsPanel.Component;

const UnifiedAddDialog = UnifiedAddDialogPanel.Component;

export const Widget = ({ onRemove }) => {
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

  const MAX_VISIBLE = 2;
  const visibleEvents = upcomingEvents.slice(0, MAX_VISIBLE);

  // Full list (upcoming + past) for the "All Events" modal so past events are
  // viewable/deletable instead of being orphaned in storage with no UI path.
  const allEvents = useMemo(() => [...localEvents, ...gcalEvents], [localEvents, gcalEvents]);
  const hasPastEvents = useMemo(() => allEvents.some((e) => isPast(e)), [allEvents]);

  // Countdown-face pin: enumerate every countdown instance so pinning can ask
  // which face to target when more than one exists.
  const { countdownIds, isPinned, isPinnedElsewhere, pin, chooser } = usePinToCountdown(allEvents);

  const syncLabel = connected && ageLabel ? ageLabel : null;

  const { cols, rows } = useWidgetSize();
  const isDefault = cols === 3 && rows === 2;
  const isGlance = cols === 1 && rows === 1;
  const fitRef = useRef(null);
  const [fitCount, setFitCount] = useState(null);
  useFitRows(fitRef, upcomingEvents, setFitCount, !isGlance);

  const dialogs = (
    <>
      {showCreate && (
        <Suspense fallback={null}>
          <UnifiedAddDialog type="event" onClose={() => setShowCreate(false)} />
        </Suspense>
      )}
      {showAll && (
        <Suspense fallback={null}>
          <EventsExpandedView onClose={() => setShowAll(false)} settings={{ content: <Settings />, title: config.title }} />
        </Suspense>
      )}
      {chooser && <CountdownPinChooser chooser={chooser} />}
    </>
  );

  const addBtn = (
    <TooltipBtn
      onClick={() => setShowCreate(true)}
      onPointerEnter={UnifiedAddDialogPanel.preload}
      onMouseDown={e => e.stopPropagation()}
      tooltip="New event"
      aria-label="New event"
      className="evt-add-btn"
    >
      <PlusLg size={14} />
    </TooltipBtn>
  );

  const eventRows = (list) => list.map(event => (
    <EventRow
      key={event.id}
      event={event}
      onRemove={removeEvent}
      onPin={countdownIds.length > 0 ? () => pin({ type: 'event', eventId: event.id }) : undefined}
      pinned={isPinned({ type: 'event', eventId: event.id })}
      pinnedElsewhere={isPinnedElsewhere({ type: 'event', eventId: event.id })}
      titleLines={rows >= 3 ? 5 : 3}
    />
  ));

  if (isGlance) {
    const next = upcomingEvents[0];
    return (
      <>
        <BaseWidget preload={SettingsPanel.preload} className="flex flex-col" onRemove={onRemove} settingsContent={<Settings />} settingsTitle={config.title}>
          {next ? (
            <GlanceTile
              value={isLiveNow(next) ? 'Now' : (fmt12(next.startTime) || 'All day')}
              phrase={isLiveNow(next)}
              tone={isLiveNow(next) ? 'accent' : undefined}
              label={next.title}
              onClick={() => setShowAll(true)}
              ariaLabel="Open all events"
            />
          ) : (
            <GlanceTile
              icon={<CalendarEvent size={18} />}
              value=""
              label="Add an event"
              onClick={() => setShowCreate(true)}
              ariaLabel="New event"
            />
          )}
        </BaseWidget>
        {dialogs}
      </>
    );
  }

  if (!isDefault) {
    return (
      <>
        <BaseWidget preload={SettingsPanel.preload} className="p-4 flex flex-col gap-3" onRemove={onRemove} settingsContent={<Settings />} settingsTitle={config.title}>
          <div className="flex items-center gap-2 shrink-0">
            <h3 className="w-heading leading-tight flex-1">{config.title}</h3>
          </div>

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
            <div ref={fitRef} className="evt-face relative flex-1 min-h-0 overflow-hidden flex flex-col gap-3.5">
              {eventRows(upcomingEvents)}
            </div>
          )}

          {(
            <div className="flex items-center justify-between shrink-0 pt-0.5">
              {upcomingEvents.length > (rows >= 3 ? (fitCount ?? MAX_VISIBLE) : Math.min(fitCount ?? MAX_VISIBLE, MAX_VISIBLE)) || hasPastEvents ? (
                <TintedChip size="md" onClick={() => setShowAll(true)} onPointerEnter={ExpandedPanel.preload} onFocus={ExpandedPanel.preload} onMouseDown={e => e.stopPropagation()}>
                  View All <ArrowRight size={13} />
                </TintedChip>
              ) : (
                <div />
              )}
              {addBtn}
            </div>
          )}
        </BaseWidget>
        {dialogs}
      </>
    );
  }

  return (
    <>
      {/* Spaced so two events with two-line titles and the footer all fit. */}
      <BaseWidget preload={SettingsPanel.preload} className="px-4 py-3.5 flex flex-col gap-2.5" onRemove={onRemove} settingsContent={<Settings />} settingsTitle={config.title}>

        {/* ── Header: title left · meta+refresh+add right ── */}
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
          <div ref={fitRef} className="evt-face relative flex-1 min-h-0 overflow-hidden flex flex-col gap-3">
            {visibleEvents.map(event => (
              <EventRow
                key={event.id}
                event={event}
                titleLines={2}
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
          {upcomingEvents.length > Math.min(fitCount ?? MAX_VISIBLE, MAX_VISIBLE) || hasPastEvents ? (
            <TintedChip size="md" onClick={() => setShowAll(true)} onPointerEnter={ExpandedPanel.preload} onFocus={ExpandedPanel.preload} onMouseDown={e => e.stopPropagation()}>
              View All <ArrowRight size={13} />
            </TintedChip>
          ) : (
            <div />
          )}

          <TooltipBtn
            onClick={() => setShowCreate(true)}
            onPointerEnter={UnifiedAddDialogPanel.preload}
            onMouseDown={e => e.stopPropagation()}
            tooltip="New event"
            aria-label="New event"
            className="evt-add-btn"
          >
            <PlusLg size={14} />
          </TooltipBtn>
        </div>

      </BaseWidget>

      {showCreate && (
        <Suspense fallback={null}>
          <UnifiedAddDialog type="event" onClose={() => setShowCreate(false)} />
        </Suspense>
      )}
      {showAll && (
        <Suspense fallback={null}>
          <EventsExpandedView onClose={() => setShowAll(false)} settings={{ content: <Settings />, title: config.title }} />
        </Suspense>
      )}
      {chooser && <CountdownPinChooser chooser={chooser} />}
    </>
  );
};
