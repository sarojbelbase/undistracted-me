import { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useWidgetSize } from '../WidgetSizeContext';
import { GlanceTile } from '../../components/ui/GlanceTile';
import { useFitRows } from './useFitRows';
import { PlusLg, ArrowRight, CalendarEvent } from '../../icons';
import { EmptyState } from '../../components/ui/EmptyState';
import { EMPTY_STATES } from '../../constants/emptyStates';
import { OfflineMark } from '../../components/ui/NoInternet';

import { BaseWidget } from '../BaseWidget';
import { useEvents, useGoogleCalendar } from '../../hooks/useEvents';
import { todayStr } from '../../utilities';
import { useAgeLabel } from '../../hooks/useAgeLabel';
import { useOnline } from '../../hooks/useOnline';
import { onClockTick } from '../../utilities/sharedClock';
import { UnifiedAddDialogPanel } from '../../components/ui/lazyUnifiedAddDialog';
import { isPast, isLiveNow, whenLabel } from './utils';
import { spanOf } from './agendaModel';
import { EVENTS_COPY as COPY } from './copy';
import { usePinToCountdown } from '../countdown/usePinToCountdown';
import { CountdownPinChooser } from '../countdown/CountdownPinChooser';
import config from './config';
import { EventRow } from '../../components/ui/EventRow';
import { TintedChip } from '../../components/ui/TintedChip';
import { RefreshIcon } from '../../assets/svg/RefreshIcon';
import { lazyPanel } from '../lazyPanel';
import { TooltipBtn } from '../../components/ui/TooltipBtn';

const SKELETON = [['60%', '40%'], ['48%', '32%']];

const EventSkeleton = () => (
  <div className="evt-skeleton" aria-hidden="true">
    {SKELETON.map(([title, time]) => (
      <div key={title} className="flex flex-col gap-1.5">
        <div className="evt-skeleton__line" style={{ width: title, height: '0.75rem' }} />
        <div className="evt-skeleton__line" style={{ width: time, height: '0.625rem' }} />
      </div>
    ))}
  </div>
);

const ExpandedPanel = lazyPanel(() => import('./ExpandedView'), 'EventsExpandedView');
const EventsExpandedView = ExpandedPanel.Component;

const SettingsPanel = lazyPanel(() => import('./Settings'), 'Settings');
const Settings = SettingsPanel.Component;

const UnifiedAddDialog = UnifiedAddDialogPanel.Component;

const MAX_VISIBLE = 2;

export const Widget = ({ onRemove }) => {
  const [localEvents, , removeEvent] = useEvents();
  const { gcalEvents, loading, connected, syncedAt, refresh } = useGoogleCalendar();
  const [showCreate, setShowCreate] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState(null);
  // By id: the listed copy of a running event has today's date written over its own.
  const editEvent = (event) => setEditing(localEvents.find((e) => e.id === event.id));
  const ageLabel = useAgeLabel(syncedAt);
  const online = useOnline();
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
        // An all day event can run for several days: it stays until the last one.
        if (!e.startTime) return spanOf(e, today).last >= today;
        const cutoff = e.endTime
          ? new Date(`${e.endDate || e.startDate}T${e.endTime}`)
          // No end time → treat as live for 30 min after start (matches isLiveNow
          // in the All Events modal, so a no-end-time event doesn't vanish from
          // the widget face while still showing "in progress" in the modal).
          : new Date(new Date(`${e.startDate}T${e.startTime}`).getTime() + 30 * 60 * 1000);
        return cutoff > now;
      })
      // One that began earlier and is still on reads as today's.
      .map((e) => (!e.startTime && e.startDate && e.startDate < today ? { ...e, startDate: today } : e))
      .sort((a, b) => {
        const aKey = `${a.startDate || today}T${a.startTime || '99:99'}`;
        const bKey = `${b.startDate || today}T${b.startTime || '99:99'}`;
        return aKey.localeCompare(bKey);
      });
  }, [localEvents, gcalEvents, now, today]);

  // Full list (upcoming + past) for the "All Events" modal so past events are
  // viewable/deletable instead of being orphaned in storage with no UI path.
  const allEvents = useMemo(() => [...localEvents, ...gcalEvents], [localEvents, gcalEvents]);
  const hasPastEvents = useMemo(() => allEvents.some((e) => isPast(e)), [allEvents]);

  // Countdown-face pin: enumerate every countdown instance so pinning can ask
  // which face to target when more than one exists.
  const { countdownIds, isPinned, isPinnedElsewhere, pin, chooser } = usePinToCountdown(allEvents);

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
      {editing && (
        <Suspense fallback={null}>
          <UnifiedAddDialog type="event" initial={editing} onClose={() => setEditing(null)} />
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

  const settings = {
    preload: SettingsPanel.preload,
    onRemove,
    settingsContent: <Settings />,
    settingsTitle: config.title,
  };

  if (isGlance) {
    const next = upcomingEvents[0];
    return (
      <>
        <BaseWidget className="flex flex-col" {...settings}>
          {next ? (
            <GlanceTile
              phrase
              value={next.title}
              label={whenLabel(next)}
              tone={isLiveNow(next) ? 'accent' : undefined}
              onClick={() => setShowAll(true)}
              onPreload={ExpandedPanel.preload}
              ariaLabel={`${next.title}, ${whenLabel(next)}. ${COPY.open}`}
            />
          ) : (
            <GlanceTile
              icon={<CalendarEvent size={18} />}
              label={COPY.tile}
              onClick={() => setShowCreate(true)}
              onPreload={UnifiedAddDialogPanel.preload}
              ariaLabel={COPY.add}
            />
          )}
        </BaseWidget>
        {dialogs}
      </>
    );
  }

  // Two rows on the usual card. A tall one shows as many as fit.
  const listed = isDefault ? upcomingEvents.slice(0, MAX_VISIBLE) : upcomingEvents;
  const seen = rows >= 3 ? fitCount ?? MAX_VISIBLE : Math.min(fitCount ?? MAX_VISIBLE, MAX_VISIBLE);
  const hasMore = upcomingEvents.length > seen || hasPastEvents;
  const titleLines = isDefault ? 2 : rows >= 3 ? 5 : 3;

  return (
    <>
      {/* Spaced so two events with two-line titles and the footer all fit. */}
      <BaseWidget className={isDefault ? 'px-4 py-3.5 flex flex-col gap-2.5' : 'p-4 flex flex-col gap-3'} {...settings}>
        <div className="flex items-center gap-2 shrink-0">
          <h3 className="w-heading leading-tight flex-1">{config.title}</h3>
          {connected && isDefault ? (
            <div className="flex items-center gap-1.5 min-w-0">
              {online ? <span className="evt-sync-label">{ageLabel}</span> : <OfflineMark at={syncedAt} />}
              <TooltipBtn
                onClick={refresh}
                disabled={loading || !online}
                tooltip={COPY.refresh}
                className="flex items-center leading-none transition-opacity hover:opacity-50 cursor-pointer select-none shrink-0"
                style={{ color: 'var(--w-ink-4)' }}
              >
                <RefreshIcon spinning={loading} />
              </TooltipBtn>
            </div>
          ) : null}
          {connected && !isDefault && !online ? <OfflineMark at={syncedAt} /> : null}
        </div>

        {upcomingEvents.length > 0 ? (
          <div ref={fitRef} className={`evt-face relative flex-1 min-h-0 overflow-hidden flex flex-col ${isDefault ? 'gap-3' : 'gap-3.5'}`}>
            {listed.map((event, i) => (
              <EventRow
                key={event.id}
                event={event}
                next={i === 0}
                titleLines={titleLines}
                onRemove={removeEvent}
                onEdit={editEvent}
                onPin={countdownIds.length > 0 ? () => pin({ type: 'event', eventId: event.id }) : undefined}
                pinned={isPinned({ type: 'event', eventId: event.id })}
                pinnedElsewhere={isPinnedElsewhere({ type: 'event', eventId: event.id })}
              />
            ))}
          </div>
        ) : loading ? (
          <EventSkeleton />
        ) : (
          <EmptyState
            fill
            size="sm"
            icon={<CalendarEvent size={18} />}
            title={EMPTY_STATES.events.empty.title}
            text={EMPTY_STATES.events.empty.text}
          />
        )}

        <div className="flex items-center justify-between shrink-0 pt-0.5">
          {hasMore ? (
            <TintedChip size="md" onClick={() => setShowAll(true)} onPointerEnter={ExpandedPanel.preload} onFocus={ExpandedPanel.preload} onMouseDown={(e) => e.stopPropagation()}>
              {COPY.all} <ArrowRight size={13} />
            </TintedChip>
          ) : (
            <div />
          )}
          <TooltipBtn
            onClick={() => setShowCreate(true)}
            onPointerEnter={UnifiedAddDialogPanel.preload}
            onMouseDown={(e) => e.stopPropagation()}
            tooltip={COPY.add}
            className="evt-add-btn"
          >
            <PlusLg size={14} />
          </TooltipBtn>
        </div>
      </BaseWidget>
      {dialogs}
    </>
  );
};
