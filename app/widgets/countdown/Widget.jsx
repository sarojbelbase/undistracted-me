import { useState, useEffect, useRef, useMemo } from "react";
import { HourglassSplit, PlusLg } from '../../icons';
import { EmptyState } from "../../components/ui/EmptyState";
import { Button } from "../../components/ui/Button";
import { BaseWidget } from "../BaseWidget";
import { useWidgetSize } from "../WidgetSizeContext";
import { useEvents, useGoogleCalendar } from "../../hooks/useEvents";
import { todayStr } from "../../utilities";
import {
  getNextOccurrence,
  formatCountdown,
  formatSince,
  formatCountdownPhrase,
  humanizeDuration,
  formatTargetDate,
  loadCustom,
  wasNotified,
  markNotified,
  sendNotification,
  resolveTarget,
} from "./utils";
import { useCountdownPin } from "./useCountdownPin";
import { fmt12 } from "../events/utils";
import { onClockTick } from "../../utilities/sharedClock";
import { CountdownExpandedView } from "./ExpandedView";
import { IconButton } from "../../components/ui/IconButton";
import { ExpandButton } from "../../components/ui/ExpandButton";
import { UnifiedAddDialog } from "../../components/ui/UnifiedAddDialog";

// ─── Auto-advance helper ─────────────────────────────────────────────────────

function resolveActiveTarget(
  target,
  totalSeconds,
  upcomingEvents,
  today,
  custom,
) {
  if (!target || totalSeconds >= 60) return target;
  if (target.mode === "since") return target; // since mode never auto-advances
  const now = new Date();
  const nextEv = upcomingEvents.find(
    (e) =>
      e.id !== target.id &&
      new Date(`${e.startDate || today}T${e.startTime || "00:00"}`) > now,
  );
  if (nextEv)
    return {
      title: nextEv.title,
      nextDate: new Date(
        `${nextEv.startDate}T${nextEv.startTime || "00:00"}`,
      ),
      startTime: nextEv.startTime,
      endTime: nextEv.endTime,
      isEvent: true,
      isGcal: nextEv._source === "gcal",
      id: nextEv.id,
      mode: "countdown",
    };
  const sorted = custom
    .map((cd) => ({ ...cd, _next: getNextOccurrence(cd) }))
    .filter(
      (cd) =>
        cd._next > now && cd.id !== target.id && cd.mode !== "since",
    )
    .sort((a, b) => a._next - b._next);
  if (sorted[0])
    return {
      title: sorted[0].title,
      nextDate: sorted[0]._next,
      startTime: sorted[0].targetTime,
      isEvent: false,
      isGcal: false,
      id: sorted[0].id,
      repeat: sorted[0].repeat,
      mode: "countdown",
    };
  // No next event/countdown to roll over to: keep showing the current target
  // through its final minute rather than flipping to the empty state.
  return target;
}

// ─── Main Widget ─────────────────────────────────────────────────────────────

function getNotifySeconds(target, nowTs) {
  if (!target) return {};
  if (target.mode === "since") return { totalSeconds: 1 };
  return formatCountdown(target.nextDate, nowTs);
}

function getDiffValues(activeTarget, nowTs) {
  if (!activeTarget) return {};
  if (activeTarget.mode === "since") return formatSince(activeTarget.nextDate, nowTs);
  return formatCountdown(activeTarget.nextDate, nowTs);
}

export const Widget = ({ id, onRemove }) => {
  const [custom, setCustom] = useState(loadCustom);
  const { pinned, setPin } = useCountdownPin(id);
  const [now, setNow] = useState(() => Date.now());
  const [expanded, setExpanded] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const { tier, cols, rows } = useWidgetSize();
  const isStrip = tier !== 'xs' && rows === 1 && cols >= 2;

  const [localEvents] = useEvents();
  const { gcalEvents } = useGoogleCalendar();
  const today = todayStr();

  // The widget re-renders every second (live countdown). Memoize the event-list
  // derivations so a 1s tick doesn't re-spread / re-parse / re-sort every event.
  const allEvents = useMemo(
    () => [...localEvents, ...(gcalEvents || [])],
    [localEvents, gcalEvents],
  );

  const upcomingEvents = useMemo(
    () =>
      allEvents
        .filter((e) => {
          const dt = new Date(`${e.startDate || today}T${e.startTime || "00:00"}`);
          return dt >= new Date(Date.now() - 2 * 60 * 1000);
        })
        .sort((a, b) => {
          const aKey = `${a.startDate || today}T${a.startTime || "99:99"}`;
          const bKey = `${b.startDate || today}T${b.startTime || "99:99"}`;
          return aKey.localeCompare(bKey);
        }),
    [allEvents, today],
  );

  // Clear the post-completion pin-clear timer on unmount so a pending
  // setTimeout can't fire setPin(null) after the widget is gone.
  const pinClearRef = useRef(null);
  useEffect(() => () => clearTimeout(pinClearRef.current), []);

  // Re-read countdowns when the unified dialog adds/edits one (it writes to
  // localStorage directly and broadcasts this event).
  useEffect(() => {
    const handler = () => setCustom(loadCustom());
    globalThis.addEventListener("countdown_events_changed", handler);
    return () => globalThis.removeEventListener("countdown_events_changed", handler);
  }, []);

  // ── Resolve target ──────────────────────────────────────────────────────────
  const { target, shouldClearPin } = useMemo(
    () => resolveTarget(pinned, allEvents, upcomingEvents, today, custom),
    [pinned, allEvents, upcomingEvents, today, custom],
  );

  // Gate the 1s tick to the granularity the phrase actually needs: the humanized
  // countdown ("in 3 years" / "in 5 min") only changes at minute boundaries, so
  // a per-second setNow would re-render 86,400×/day for a once-a-minute change.
  // Second-granularity only in the final 60s (where "in <1 min" flips to "now").
  const lastTickRef = useRef(0);
  useEffect(() => {
    return onClockTick(() => {
      const t = Date.now();
      const deadline = target?.nextDate?.getTime();
      const finalMinute =
        target && target.mode !== "since" && deadline != null &&
        deadline - t >= 0 && deadline - t < 60_000;
      const bucket = finalMinute ? t : Math.floor(t / 60_000);
      if (bucket === lastTickRef.current) return;
      lastTickRef.current = bucket;
      setNow(t);
    });
  }, [target?.nextDate, target?.mode]);

  useEffect(() => {
    if (!shouldClearPin) return;
    const tid = setTimeout(() => setPin(null), 0);
    return () => clearTimeout(tid);
  }, [shouldClearPin]);

  // ── Notifications ──────────────────────────────────────────────────────────
  const notifSeconds = getNotifySeconds(target, now);
  const { totalSeconds = 0 } = notifSeconds;
  const notifKey = target ? `${target.id ?? target.title}` : null;

  useEffect(() => {
    if (!notifKey || totalSeconds > 0 || target?.mode === "since") return;
    if (wasNotified(notifKey)) return;
    markNotified(notifKey);
    if (target.isEvent) {
      sendNotification(
        target.title,
        target.isGcal
          ? "Google Calendar event is starting"
          : "Event is starting",
      );
    } else {
      // Title in the title slot; "Countdown complete" is the body. Previously
      // these were swapped, so the notification read 'Your countdown for
      // "Countdown complete" just ended.'
      sendNotification(target.title, "Countdown complete");
    }

    if (pinned?.type === "custom") {
      const cd = custom.find((c) => c.id === pinned.id);
      if (cd?.repeat === "none") pinClearRef.current = setTimeout(() => setPin(null), 10_000);
    }
    if (pinned?.type === "event") {
      pinClearRef.current = setTimeout(() => setPin(null), 10_000);
    }
    // Clear the pending auto-clear if the effect re-runs (e.g. the user re-pins
    // within the 10s window) so a stale timer can't wipe a fresh pin.
    return () => clearTimeout(pinClearRef.current);
  }, [notifKey, totalSeconds, target, pinned, custom]);

  // ── Compute display values ──────────────────────────────────────────────────
  const activeTarget = resolveActiveTarget(
    target,
    totalSeconds,
    upcomingEvents,
    today,
    custom,
  );
  const isSince = activeTarget?.mode === "since";

  const diffValues = getDiffValues(activeTarget, now);
  const {
    days: aDays = 0,
    hours: aHours = 0,
    minutes: aMins = 0,
    totalSeconds: aTotalSecs = 0,
  } = diffValues;

  // ── Split text: title label + hero time phrase ─────────────────────────────
  const titlePart = activeTarget?.title || '';
  const timePart = useMemo(() => {
    if (!activeTarget) return '';
    if (isSince) return humanizeDuration(aDays, aHours, aMins, 'past');
    return formatCountdownPhrase(aDays, aHours, aMins, aTotalSecs);
  }, [isSince, aDays, aHours, aMins, aTotalSecs, activeTarget]);

  // Ghost numeral: the leading number of the phrase ("4" in "in 4 years").
  // Rendered as a faint oversized backdrop digit; hidden for non-numeric
  // phrases ("next week", "tomorrow", "now", "yesterday", "just now").
  const ghostNum = useMemo(() => {
    const m = timePart.match(/\d+/);
    return m ? m[0] : '';
  }, [timePart]);

  // ── Minimal metadata: time + smart day label (no recurrence on face) ──────
  const metaTime = useMemo(() => {
    if (!activeTarget?.startTime) return '';
    return fmt12(activeTarget.startTime);
  }, [activeTarget?.startTime]);

  const dayLabel = useMemo(() => {
    if (!activeTarget?.nextDate) return '';
    const d = activeTarget.nextDate;
    // Derive "today" from the ticking `now` state (not a render-time `new Date()`)
    // so the Today/Tomorrow/Yesterday label flips at midnight while mounted.
    const nowDate = new Date(now);
    const today = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
    const targetDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diff = Math.round((targetDay - today) / 86400000);

    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff === -1) return 'Yesterday';

    if (d.getFullYear() === nowDate.getFullYear()) {
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    }
    return formatTargetDate(d);
  }, [activeTarget?.nextDate, now]);

  const showMeta = metaTime || dayLabel;

  // ── Hero sizing: pure CSS, no measuring ────────────────────────────────────
  // The phrase may wrap onto at most two lines; the font is the smaller of a
  // height cap and the width that fits the longest line (avg glyph ~0.56em).
  const heroFont = (maxLines, availCqw, capCqmin) => {
    const words = timePart.split(/\s+/).filter(Boolean);
    let longest = Math.max(1, timePart.length);
    if (maxLines > 1 && words.length > 1) {
      longest = Infinity;
      for (let i = 1; i < words.length; i++) {
        const a = words.slice(0, i).join(' ').length;
        const b = words.slice(i).join(' ').length;
        longest = Math.min(longest, Math.max(a, b));
      }
      longest = Math.min(longest, timePart.length);
    }
    const k = (availCqw / (0.56 * Math.max(longest, 3))).toFixed(2);
    return `min(${capCqmin}cqmin, ${k}cqw)`;
  };
  const numMatch = timePart.match(/^(?:in\s+)?(\d+)\s+(.+)$/);
  const heroClamp = { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' };
  const titleClamp = { overflowWrap: 'anywhere' };

  return (
    <>
      <BaseWidget
        className={tier === "xs" ? "p-2" : isStrip ? "p-3" : "p-4"}
        onRemove={onRemove}
      >
        {/* Overlay action: absolute so it adds no header row and the face
            keeps the full card height. */}
        {tier !== 'xs' && (
        <div className="absolute top-2 right-2 z-10 flex items-center gap-1">
          <ExpandButton label="All countdowns" onClick={() => setExpanded(true)} />
          <IconButton label="New countdown" size="sm" accent className="um-hover-action" onClick={() => setAddOpen(true)}>
            <PlusLg size={14} />
          </IconButton>
        </div>
        )}
        {activeTarget ? (
          tier === 'xs' ? (
            <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center gap-1">
              {numMatch ? (
                <>
                  <span className="cdn-time-hero" style={{ fontSize: '34cqmin', lineHeight: 1 }}>{numMatch[1]}</span>
                  <span className="w-sub-soft" style={{ fontSize: '11cqmin', lineHeight: 1.1, maxWidth: '100%', ...heroClamp, WebkitLineClamp: 1 }}>{numMatch[2]}</span>
                </>
              ) : (
                <span className="cdn-time-hero" style={{ fontSize: heroFont(2, 80, 18), ...heroClamp }}>{timePart}</span>
              )}
              <span className="cdn-title-text" style={{ fontSize: '11cqmin', textAlign: 'center', ...titleClamp }}>{titlePart}</span>
            </div>
          ) : isStrip ? (
            <div className="flex-1 min-h-0 flex items-center gap-3">
              <div className="flex flex-col min-w-0" style={{ flex: '1.25 1 0', gap: 2 }}>
                <span className="cdn-title-text" style={{ fontSize: '0.8rem', ...titleClamp }}>{titlePart}</span>
                {showMeta && (
                  <span className="cdn-meta-row" style={{ fontSize: '0.68rem', flexWrap: 'nowrap', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>
                    {dayLabel || metaTime}
                  </span>
                )}
              </div>
              <div className="cdn-time-hero text-right" style={{ flex: '0.9 1 0', minWidth: 0, fontSize: heroFont(2, 36, 26), ...heroClamp, paddingRight: 28 }}>
                {timePart}
              </div>
            </div>
          ) : (
            <div className="cdn-widget-face">
              {ghostNum && (
                <span className="cdn-ghost-num" aria-hidden="true" style={{ fontSize: '95cqmin' }}>
                  {ghostNum}
                </span>
              )}
              <span className="cdn-mode-label">{isSince ? 'Since' : 'Countdown'}</span>
              <div className="cdn-content-wrap">
                <div className="cdn-text-block">
                  {titlePart && <div className="cdn-title-text" style={{ fontSize: '0.8rem', ...titleClamp }}>{titlePart}</div>}
                  {timePart && (
                    <div className="cdn-time-hero" style={{ fontSize: heroFont(2, 82, 22), ...heroClamp }}>
                      {timePart}
                    </div>
                  )}
                </div>
                {showMeta && (
                  <div className="cdn-meta-row" style={{ fontSize: '0.72rem' }}>
                    {metaTime && <span>{metaTime}</span>}
                    {metaTime && dayLabel && <span className="cdn-meta-dot">·</span>}
                    {dayLabel && <span>{dayLabel}</span>}
                  </div>
                )}
              </div>
            </div>
          )
        ) : tier === 'xs' ? (
          <button
            type="button"
            aria-label="Add countdown"
            className="flex-1 min-h-0 w-full flex flex-col items-center justify-center gap-1"
            style={{ background: 'none', border: 0, color: 'var(--w-accent)', cursor: 'pointer' }}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => setAddOpen(true)}
          >
            <HourglassSplit size={22} />
            <span className="w-sub-bold">Add</span>
          </button>
        ) : isStrip ? (
          <div className="flex-1 min-h-0 flex items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2 min-w-0" style={{ color: 'var(--w-accent)' }}>
              <HourglassSplit size={18} />
              <span className="w-sub-bold truncate" style={{ color: 'var(--w-ink-2)' }}>No countdown</span>
            </div>
            <Button variant="soft" size="sm" onClick={() => setAddOpen(true)}>Add</Button>
          </div>
        ) : (
          <EmptyState
            fill
            size="sm"
            icon={<HourglassSplit size={18} />}
            title="No countdown"
            action={<Button variant="soft" size="sm" onClick={() => setAddOpen(true)}>Add countdown</Button>}
          />
        )}
      </BaseWidget>

      {expanded && <CountdownExpandedView onClose={() => setExpanded(false)} widgetId={id} />}
      {addOpen && <UnifiedAddDialog type="countdown" onClose={() => setAddOpen(false)} />}
    </>
  );
};