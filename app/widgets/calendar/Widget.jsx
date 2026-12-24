import React, { useState, useEffect, useRef, useCallback, useMemo, Suspense } from 'react';
import { BaseWidget } from '../BaseWidget';
import { useWidgetSettings } from '../useWidgetSettings';
import { lazyPanel } from '../lazyPanel';
import config from './config';
import { useEvents, useGoogleCalendar } from '../../hooks/useEvents';
import { useHolidays } from '../../hooks/useHolidays';
import { onClockTick } from '../../utilities/sharedClock';
import { getTimeZoneAwareDayJsInstance } from '../../utilities';
import dayjs from 'dayjs';
import { WEEK_DAYS, DEFAULTS, buildCalendarData, otherDate } from './utils';
import { EventRow } from '../../components/ui/EventRow';
import { Popup } from '../../components/ui/Popup';
import { ChevronLeftIcon } from '../../assets/svg/ChevronLeftIcon';
import { ChevronRightIcon } from '../../assets/svg/ChevronRightIcon';
import { CANVAS_HOVER_OVERLAY } from '../../theme/canvas';
import { TooltipBtn } from '../../components/ui/TooltipBtn';
import { UnifiedAddDialogPanel } from '../../components/ui/lazyUnifiedAddDialog';
import { useWidgetSize } from '../WidgetSizeContext';
import { Button } from '../../components/ui/Button';
import { useCalendarChoice } from '../CalendarChoice';

const SettingsPanel = lazyPanel(() => import('./Settings'), 'Settings');
const Settings = SettingsPanel.Component;

const UnifiedAddDialog = UnifiedAddDialogPanel.Component;

// ── Tooltips ─────────────────────────────────────────────────────────────────

const DayTooltip = React.memo(({ date, events, holidays, anchor }) => (
  <Popup anchor={anchor} className="p-3 gap-2.5 max-w-65">
    {date && <span className="cal-other-date">{date}</span>}
    {holidays.map((h, i) => (
      <div key={`holiday-${i}`} className="flex items-center gap-2">
        <span
          className="w-[3.5px] h-[3.5px] rounded-full shrink-0"
          style={{ backgroundColor: h.kind === 'international' ? 'var(--w-sunset)' : 'var(--w-danger)' }}
        />
        <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--w-ink-1)' }}>{h.name}</span>
      </div>
    ))}
    {events.map(e => (
      <EventRow key={e.id} event={e} showPrefix={false} showMeet={false} compact />
    ))}
  </Popup>
));

const AddTooltip = ({ anchor }) => (
  <Popup anchor={anchor} preferAbove className="px-2.5 py-1.5">
    <span style={{ fontSize: '11px', color: 'var(--w-ink-2)', whiteSpace: 'nowrap' }}>Add new event</span>
  </Popup>
);

// ── Day Cell ─────────────────────────────────────────────────────────────────

const DayCell = ({ day, isWeekend, isCurrent, eventsForDay, holidaysForDay, dateStr, otherDay, spokenDay, isHoliday, isIntl, onAddEvent }) => {
  const [anchor, setAnchor] = useState(null);
  const [hoverRect, setHoverRect] = useState(null);
  const [hovered, setHovered] = useState(false);
  const ref = useRef(null);
  const hasEvents = eventsForDay.length > 0;
  const hasHolidays = holidaysForDay.length > 0;

  const handleMouseEnter = () => {
    setHovered(true);
    if (!ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const rect = { left: r.left, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    setHoverRect(rect);
    if (hasEvents || hasHolidays || otherDay) setAnchor(rect);
  };

  const handleMouseLeave = () => {
    setHovered(false);
    setAnchor(null);
    setHoverRect(null);
  };

  const handleClick = () => {
    if (day && dateStr && onAddEvent) onAddEvent(dateStr);
  };

  if (!day) return <div className="cal-day-cell--empty" />;

  return (
    <>
      <Button variant="bare"
        ref={ref}
        type="button"
        onClick={handleClick}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`cal-day-cell${isCurrent ? ' cal-day-cell--today' : isWeekend ? ' cal-day-cell--weekend' : ' cal-day-cell--weekday'}`}
        style={isCurrent ? undefined : { backgroundColor: hovered ? CANVAS_HOVER_OVERLAY : undefined }}
        aria-label={`Add event on ${dateStr}${spokenDay ? `, ${spokenDay}` : ''}`}
      >
        <span
          className="cal-day-cell__number"
          style={{
            opacity: hovered ? 0 : 1,
            color: !isCurrent
              ? isHoliday ? 'var(--w-danger)' : isIntl ? 'var(--w-sunset)' : undefined
              : undefined,
          }}
        >
          {day}
        </span>
        <span
          aria-hidden="true"
          className="cal-day-cell__plus"
          style={{ color: isCurrent ? 'var(--w-accent-fg)' : 'var(--w-accent)' }}
        >
          <svg width="9" height="9" viewBox="0 0 9 9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M4.5 1v7M1 4.5h7" />
          </svg>
        </span>
        {hasEvents && (
          <span
            aria-hidden="true"
            className="cal-day-cell__dot"
            style={{
              backgroundColor: isCurrent ? 'var(--w-accent-fg)' : 'var(--w-accent)',
              opacity: hovered ? 0 : 1,
            }}
          />
        )}
      </Button>
      {hovered && hoverRect && <AddTooltip anchor={hoverRect} />}
      {anchor && <DayTooltip date={otherDay} events={eventsForDay} holidays={holidaysForDay} anchor={anchor} />}
    </>
  );
};

// ── Helpers ──────────────────────────────────────────────────────────────────

const ChevronLeft = () => <ChevronLeftIcon />;
const ChevronRight = () => <ChevronRightIcon />;

/** Pad an array of day objects to exactly `len` items with empty slots. */
const padDays = (days, len = 7) => {
  const out = days.slice(0, len);
  while (out.length < len) out.push({ date: null, isCurrent: false });
  return out;
};

/** Build a date string for a day object given calendar context. */
const dayDateStr = (day, calendarData) => {
  if (!day || day.date == null) return null;
  if (day.adDate) return day.adDate;
  return `${String(calendarData.year).padStart(4, '0')}-${String(calendarData.month).padStart(2, '0')}-${String(day.date).padStart(2, '0')}`;
};

// ── Skeleton ─────────────────────────────────────────────────────────────────

const CalendarSkeleton = () => (
  <>
    <div className="flex items-center justify-between">
      <div className="flex items-baseline gap-2 min-w-0">
        <span className="cal-skeleton__label" />
        <span className="cal-skeleton__sublabel" />
      </div>
      <div className="flex items-center gap-0.5 shrink-0">
        <span className="cal-skeleton__nav" />
        <span className="cal-skeleton__nav" />
      </div>
    </div>
    <div className="grid grid-cols-7 gap-x-1 text-center">
      {Array.from({ length: 7 }).map((_, i) => (
        <span key={i} className="cal-skeleton__weekday" />
      ))}
    </div>
    {[0, 1].map((row) => (
      <div key={row} className="grid grid-cols-7 gap-x-1 text-center cal-week-row">
        {Array.from({ length: 7 }).map((_, i) => (
          <span key={i} className="cal-skeleton__day" />
        ))}
      </div>
    ))}
  </>
);

// ── Widget ───────────────────────────────────────────────────────────────────

export const Widget = ({ id = 'calendar', onRemove }) => {
  const [settings, updateSetting] = useWidgetSettings(id, DEFAULTS);
  const { showHolidays, showOtherDate } = settings;
  const calendarType = useCalendarChoice(settings.calendarType);
  const { cols, rows } = useWidgetSize();
  const isGlance = cols === 1 && rows === 1;
  // Weeks shown: two at the default size; the whole month (up to six) when 3 rows tall.
  const weeksShown = rows >= 3 ? 6 : 2;
  const tall = weeksShown > 2;

  // monthOffset: which month relative to today (0 = current)
  const [monthOffset, setMonthOffset] = useState(0);
  // startWeek: which week index within calendarData.days is the top row
  const [startWeek, setStartWeek] = useState(0);
  // Set when "Previous week" crosses into the previous month, so we can land on
  // its *last* two weeks once the new month's data (and totalWeeks) has loaded.
  const pendingPrevCross = useRef(false);
  // Tracks the month we've anchored startWeek to today; reset on change so the
  // view re-centres on today's week after switching calendar type.
  const anchoredOffsetRef = useRef(null);

  const [calendarData, setCalendarData] = useState(() => buildCalendarData(calendarType, 0));
  const [localEvents] = useEvents();
  const { gcalEvents, loading: gcalLoading } = useGoogleCalendar();
  const events = useMemo(() => [...localEvents, ...gcalEvents], [localEvents, gcalEvents]);
  // Bucket events once per date (O(n)) instead of re-filtering the full list per
  // day cell (O(cells × n)): matters as a synced GCal list grows.
  const eventsByDay = useMemo(() => {
    const m = new Map();
    for (const e of events) {
      if (!e.startDate) continue;
      const bucket = m.get(e.startDate);
      if (bucket) bucket.push(e);
      else m.set(e.startDate, [e]);
    }
    return m;
  }, [events]);
  const { dates: holidayDates, names: holidayNames, intlDates, intlNames } = useHolidays();
  const [createDate, setCreateDate] = useState(null);

  const otherDayFor = (dateStr) => (showOtherDate && dateStr ? otherDate(dateStr, calendarType) : null);

  // Show a skeleton while Google Calendar events are still loading on first
  // mount (mirrors the events widget), so the day-cell dots don't pop in late.
  const showSkeleton = gcalLoading && gcalEvents.length === 0;

  // Holidays for a date as a flat [{ name, kind }] list (Nepali first).
  const holidaysForDate = useCallback((dateStr) => {
    if (!dateStr) return [];
    const out = [];
    for (const n of holidayNames.get(dateStr) ?? []) out.push({ name: n, kind: 'nepali' });
    for (const n of intlNames.get(dateStr) ?? []) out.push({ name: n, kind: 'international' });
    return out;
  }, [holidayNames, intlNames]);

  // ── Rebuild calendar data when month changes ───────────────────────────────
  const rebuild = useCallback(() => {
    setCalendarData(buildCalendarData(calendarType, monthOffset));
  }, [calendarType, monthOffset]);

  useEffect(() => {
    rebuild();
    if (monthOffset !== 0) return;
    // Rebuild when the day turns: a timer counting hours is late past midnight.
    // The day turns in the calendar's own zone, Nepal's for the Nepali one.
    const dayNow = () => (calendarType === 'bs' ? getTimeZoneAwareDayJsInstance() : dayjs()).date();
    let day = dayNow();
    return onClockTick(() => {
      const today = dayNow();
      if (today === day) return;
      day = today;
      rebuild();
    });
  }, [rebuild, monthOffset, calendarType]);

  useEffect(() => { setMonthOffset(0); anchoredOffsetRef.current = null; }, [calendarType]);

  // ── Compute week geometry ──────────────────────────────────────────────────
  const totalWeeks = Math.ceil(calendarData.days.length / 7);

  // When data loads for the current month, anchor startWeek so today is visible.
  // Guarded by anchoredOffsetRef so a day's rebuild (which regenerates the same
  // month's data and changes `calendarData`'s reference) does NOT re-anchor and
  // silently snap the user's week paging back to today.
  useEffect(() => {
    if (monthOffset !== 0) {
      anchoredOffsetRef.current = null;
      return;
    }
    const todayIdx = calendarData.days.findIndex(d => d.isCurrent);
    if (todayIdx < 0) return;
    if (anchoredOffsetRef.current === 0) return; // already anchored this month
    anchoredOffsetRef.current = 0;
    const todayWeek = Math.floor(todayIdx / 7);
    // Show today's week as the first row, unless it's the very last week
    // (then show second-to-last week as first row so today is in row 2)
    const initial = todayWeek < totalWeeks - 1 ? todayWeek : Math.max(0, todayWeek - 1);
    setStartWeek(initial);
  }, [calendarData, monthOffset, totalWeeks]);

  // Clamp startWeek when totalWeeks changes (e.g. after month transition)
  useEffect(() => {
    if (totalWeeks > 0 && startWeek >= totalWeeks) {
      setStartWeek(Math.max(0, totalWeeks - 2));
    }
  }, [totalWeeks, startWeek]);

  // Land on the *last* two weeks of the previous month after a backward cross
  // (the previous month's week count isn't known until its data loads).
  useEffect(() => {
    if (!pendingPrevCross.current) return;
    pendingPrevCross.current = false;
    const tw = Math.ceil(calendarData.days.length / 7);
    setStartWeek(Math.max(0, tw - 2));
  }, [calendarData]);

  // ── Navigation ─────────────────────────────────────────────────────────────
  const goPrev = () => {
    if (startWeek > 0) {
      setStartWeek(startWeek - 1);
      return;
    }
    // Cross into previous month: flag so we land at its last weeks on load.
    pendingPrevCross.current = true;
    setMonthOffset(m => m - 1);
    setStartWeek(0);
  };

  const goNext = () => {
    if (startWeek + weeksShown < totalWeeks) {
      setStartWeek(startWeek + 1);
      return;
    }
    // Cross into next month
    setMonthOffset(m => m + 1);
    setStartWeek(0);
  };

  const goToday = () => {
    setMonthOffset(0);
    // If we're already on the current month, setMonthOffset(0) is a no-op and
    // the anchoring effect below won't re-run: so set startWeek directly.
    // Otherwise (cross-month) todayIdx is -1 and the rebuild + anchor effect
    // will handle it once the current month's data loads.
    const todayIdx = calendarData.days.findIndex((d) => d.isCurrent);
    if (todayIdx >= 0) {
      const todayWeek = Math.floor(todayIdx / 7);
      setStartWeek(todayWeek < totalWeeks - 1 ? todayWeek : Math.max(0, todayWeek - 1));
    }
  };

  // ── Are we viewing the "current" fortnight? ─────────────────────────────────
  const viewingToday = monthOffset === 0 && (() => {
    const todayIdx = calendarData.days.findIndex(d => d.isCurrent);
    if (todayIdx < 0) return false;
    const todayWeek = Math.floor(todayIdx / 7);
    return todayWeek >= startWeek && todayWeek < startWeek + weeksShown;
  })();

  // ── Slice two weeks ────────────────────────────────────────────────────────
  // Taller cards never start so late that the extra rows would be empty.
  const shownStart = weeksShown > 2 ? Math.min(startWeek, Math.max(0, totalWeeks - weeksShown)) : startWeek;
  const week1 = padDays(calendarData.days.slice(shownStart * 7, shownStart * 7 + 7));
  const week2 = padDays(calendarData.days.slice((shownStart + 1) * 7, (shownStart + 1) * 7 + 7));

  // ── Render ─────────────────────────────────────────────────────────────────
  if (isGlance) {
    const todayIdx = calendarData.days.findIndex((d) => d.isCurrent);
    const today = calendarData.days[todayIdx];
    const title = `${calendarData.label} ${today?.date ?? calendarData.sublabel}`;
    const todayCount = today ? eventsByDay.get(dayDateStr(today, calendarData))?.length ?? 0 : 0;
    return (
      <BaseWidget
        preload={SettingsPanel.preload}
        className="flex flex-col"
        settingsTitle={config.title}
        settingsContent={<Settings calendarType={settings.calendarType} showHolidays={showHolidays} showOtherDate={showOtherDate} onChange={updateSetting} />}
        onRemove={onRemove}
      >
        <div
          className="um-minimonth"
          role="img"
          aria-label={`${title} ${calendarData.sublabel}, today${todayCount ? `, ${todayCount} ${todayCount === 1 ? 'event' : 'events'}` : ''}`}
        >
          <span className="um-minimonth__title">{title}</span>
          <div className="um-minimonth__grid" aria-hidden="true">
            {calendarData.days.map((d, i) => {
              if (d.date == null) return <span key={`pad-${i}`} />;
              const date = dayDateStr(d, calendarData);
              const column = i % 7;
              // One color each, the strongest wins.
              let kind = eventsByDay.has(date) ? 'event' : null;
              if (column === 0 || column === 6) kind = 'weekend';
              if (showHolidays && intlDates.has(date)) kind = 'intl';
              if (showHolidays && holidayDates.has(date)) kind = 'holiday';
              if (d.isCurrent) kind = 'today';
              let cls = 'um-minimonth__day';
              if (kind) cls += ` um-minimonth__day--${kind}`;
              if (i < todayIdx) cls += ' um-minimonth__day--past';
              return <span key={d.date} className={cls} />;
            })}
          </div>
        </div>
      </BaseWidget>
    );
  }

  const extraWeeks = weeksShown > 2
    ? Array.from({ length: weeksShown - 2 }, (_, k) => calendarData.days.slice((shownStart + 2 + k) * 7, (shownStart + 2 + k) * 7 + 7)).filter((w) => w.length > 0).map((w) => padDays(w))
    : [];

  return (
    <>
      <BaseWidget
        preload={SettingsPanel.preload}
        className="p-4 flex flex-col gap-2.5"
        settingsTitle={config.title}
        settingsContent={<Settings calendarType={settings.calendarType} showHolidays={showHolidays} showOtherDate={showOtherDate} onChange={updateSetting} />}
        onRemove={onRemove}
      >
        {showSkeleton ? (
          <CalendarSkeleton />
        ) : (
          <>
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="w-heading truncate">{calendarData.label}</span>
            {calendarData.sublabel && (
              <span className="w-caption font-medium shrink-0">{calendarData.sublabel}</span>
            )}
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            {!viewingToday && (
              <Button variant="bare"
                onClick={goToday}
                className="cal-today-btn"
                aria-label="Go to Today"
              >
                Go to Today
              </Button>
            )}
            <TooltipBtn
              onClick={goPrev}
              tooltip="Previous week"
              className="cal-nav-btn"
              aria-label="Previous week"
            >
              <ChevronLeft />
            </TooltipBtn>
            <TooltipBtn
              onClick={goNext}
              tooltip="Next week"
              className="cal-nav-btn"
              aria-label="Next week"
            >
              <ChevronRight />
            </TooltipBtn>
          </div>
        </div>

        {/* Day labels */}
        <div className="grid grid-cols-7 gap-x-1 text-center">
          {WEEK_DAYS.map(d => (
            <div key={d} className="cal-weekday-header">{d}</div>
          ))}
        </div>

        {/* Week row 1 */}
        <div className={`grid grid-cols-7 gap-x-1 text-center cal-week-row${tall ? ' cal-week-row--fill' : ''}`}>
          {week1.map((day, i) => {
            const isWeekend = i === 0 || i === 6;
            const dateStr = dayDateStr(day, calendarData);
            const eventsForDay = dateStr ? (eventsByDay.get(dateStr) ?? []) : [];
            return (
              <DayCell
                key={dateStr ?? `w1-empty-${i}`}
                day={day.date}
                isCurrent={day.isCurrent}
                isWeekend={isWeekend}
                isHoliday={showHolidays && dateStr ? holidayDates.has(dateStr) : false}
                isIntl={showHolidays && dateStr ? intlDates.has(dateStr) : false}
                holidaysForDay={showHolidays ? holidaysForDate(dateStr) : []}
                eventsForDay={eventsForDay}
                dateStr={dateStr}
                otherDay={otherDayFor(dateStr)}
                spokenDay={calendarType === 'ad' ? otherDayFor(dateStr) : null}
                onAddEvent={setCreateDate}
              />
            );
          })}
        </div>

        {/* Week row 2 */}
        <div className={`grid grid-cols-7 gap-x-1 text-center cal-week-row cal-week-row--secondary${tall ? ' cal-week-row--fill' : ''}`}>
          {week2.map((day, i) => {
            const isWeekend = i === 0 || i === 6;
            const dateStr = dayDateStr(day, calendarData);
            const eventsForDay = dateStr ? (eventsByDay.get(dateStr) ?? []) : [];
            return (
              <DayCell
                key={dateStr ?? `w2-empty-${i}`}
                day={day.date}
                isCurrent={day.isCurrent}
                isWeekend={isWeekend}
                isHoliday={showHolidays && dateStr ? holidayDates.has(dateStr) : false}
                isIntl={showHolidays && dateStr ? intlDates.has(dateStr) : false}
                holidaysForDay={showHolidays ? holidaysForDate(dateStr) : []}
                eventsForDay={eventsForDay}
                dateStr={dateStr}
                otherDay={otherDayFor(dateStr)}
                spokenDay={calendarType === 'ad' ? otherDayFor(dateStr) : null}
                onAddEvent={setCreateDate}
              />
            );
          })}
        </div>
        {extraWeeks.map((wk, wi) => (
          <div key={`extra-${wi}`} className={`grid grid-cols-7 gap-x-1 text-center cal-week-row cal-week-row--secondary${tall ? ' cal-week-row--fill' : ''}`}>
            {wk.map((day, i) => {
              const isWeekend = i === 0 || i === 6;
              const dateStr = dayDateStr(day, calendarData);
              const eventsForDay = dateStr ? (eventsByDay.get(dateStr) ?? []) : [];
              return (
                <DayCell
                  key={dateStr ?? `w${wi + 3}-empty-${i}`}
                  day={day.date}
                  isCurrent={day.isCurrent}
                  isWeekend={isWeekend}
                  isHoliday={showHolidays && dateStr ? holidayDates.has(dateStr) : false}
                  isIntl={showHolidays && dateStr ? intlDates.has(dateStr) : false}
                  holidaysForDay={showHolidays ? holidaysForDate(dateStr) : []}
                  eventsForDay={eventsForDay}
                  dateStr={dateStr}
                  otherDay={otherDayFor(dateStr)}
                  spokenDay={calendarType === 'ad' ? otherDayFor(dateStr) : null}
                  onAddEvent={setCreateDate}
                />
              );
            })}
          </div>
        ))}
          </>
        )}
      </BaseWidget>

      {createDate && (
        <Suspense fallback={null}>
          <UnifiedAddDialog
            type="event"
            initialDate={createDate}
            onClose={() => setCreateDate(null)}
          />
        </Suspense>
      )}
    </>
  );
};
